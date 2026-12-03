/**
 * The web interface's server side.
 *
 *   GET  /login          sign in with GitHub (only the allowed account)
 *   GET  /callback       back from GitHub: start a session (shared with the
 *                        assistants' sign-in, see isWebRoute)
 *   /api/*               the JSON API the single-page app calls
 *
 * The app itself (web/, built into dist/web) is served as static assets.
 * A session is a random id in an HttpOnly, Secure, SameSite=Strict cookie;
 * KV keeps only its hash. Every write must also come from this origin.
 * The owner writes as themself and may change protected files: protection
 * only applies to assistants.
 */

import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider";
import {
  baseUrl,
  exchangeCode,
  fetchGithubUser,
  type GithubAppEnv,
  githubAuthorizeUrl,
  randomToken,
  revokeGithubToken,
  SignInError,
} from "./signin.ts";
import { type Env, SCOPE_WRITE } from "./env.ts";
import { assertSize, findSecret, MemoryError, normalizePath, oneLine } from "./guard.ts";
import { htmlHeaders, messagePage } from "./html.ts";
import {
  APPROVED_PREFIX,
  DISCARDED_PREFIX,
  formatRule,
  insertRule,
  type Proposal,
  parseProposals,
  removeProposal,
  rulesOf,
  rulesSectionTitle,
} from "./proposals.ts";
import { searchFiles, titleOf } from "./search.ts";
import { loadSettings, saveSettings } from "./settings.ts";
import { type AppKV, type CommitAuthor, type CommitInfo, ConflictError, GitHubStore, type StoreOptions } from "./store.ts";
import { CONTEXT_FILE, isProtected, PROPOSALS_FILE } from "./tools.ts";
import { forgetUsage, readUsage } from "./usage.ts";

export type WebEnv = Pick<
  Env,
  "PUBLIC_URL" | "MEMORY_REPO" | "MEMORY_BRANCH" | "GITHUB_TOKEN" | "ALLOWED_GITHUB_USER_ID" | "PROTECTED_PATHS"
> &
  GithubAppEnv & {
    OAUTH_KV: AppKV;
    OAUTH_PROVIDER: Pick<OAuthHelpers, "listUserGrants" | "revokeGrant">;
  };

export interface WebOptions {
  /** GitHub API fetch: tests and the local demo pass an in-memory GitHub. */
  fetch?: StoreOptions["fetch"];
}

interface WebSession {
  githubId: string;
  login: string;
  created: string;
}

const SESSION_COOKIE = "__Host-oam-session";
const LOGIN_COOKIE = "__Host-oam-login";
const SESSION_TTL = 30 * 24 * 3600;
const LOGIN_TTL = 600;
const ACTIVITY_DAYS = 14;
const SENSITIVE_TRAILER = "Sensitive-data check";

/**
 * Requests this module answers. Both sign-ins come back to /callback, because
 * a GitHub OAuth app may accept only its exact callback URL: the web
 * interface's is the one that carries this browser's login cookie, which
 * holds the same random state GitHub sends back.
 */
export function isWebRoute(request: Request): boolean {
  const url = new URL(request.url);
  if (url.pathname === "/login" || url.pathname.startsWith("/api/")) return true;
  const state = url.searchParams.get("state");
  return url.pathname === "/callback" && !!state && state === readCookie(request, LOGIN_COOKIE);
}

/** An error whose message is meant for the person using the app. */
class HttpError extends Error {
  readonly status: number;
  readonly extra: Record<string, unknown>;
  constructor(status: number, message: string, extra: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export async function handleWeb(request: Request, env: WebEnv, options: WebOptions = {}): Promise<Response> {
  const url = new URL(request.url);
  try {
    if (url.pathname === "/login" && request.method === "GET") return await startLogin(env);
    if (url.pathname === "/callback" && request.method === "GET") return await finishLogin(request, env);
    if (!url.pathname.startsWith("/api/")) return json({ error: "Non trovato." }, 404);
    assertSameOrigin(request, env);
    const session = await readSession(request, env);
    if (!session) return json({ error: "Accedi per continuare.", signedOut: true }, 401);
    return await api(request, url, env, session, options);
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.message, ...error.extra }, error.status);
    if (error instanceof ConflictError) {
      return json(
        { error: "La nota è cambiata nel frattempo, forse l'ha aggiornata un assistente. Ricarica e riprova.", conflict: true },
        409,
      );
    }
    if (error instanceof MemoryError) return json({ error: error.message }, 400);
    if (error instanceof SignInError) {
      return new Response(messagePage("Accesso con GitHub non riuscito", error.message), {
        status: 502,
        headers: htmlHeaders(),
      });
    }
    console.error("Web request failed", error);
    return json({ error: "Errore inatteso del server. Riprova tra poco." }, 500);
  }
}

// ---- sessions and sign-in -----------------------------------------------------

function json(body: unknown, status = 200, headers?: Headers): Response {
  const h = headers ?? new Headers();
  h.set("Content-Type", "application/json; charset=utf-8");
  h.set("Cache-Control", "no-store");
  h.set("X-Content-Type-Options", "nosniff");
  return new Response(JSON.stringify(body), { status, headers: h });
}

function cookie(name: string, value: string, maxAge: number, sameSite: "Strict" | "Lax"): string {
  return `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=${sameSite}`;
}

function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("Cookie") ?? "").split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
  return null;
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const sessionKey = async (id: string) => `web-session:v1:${await sha256(id)}`;

/** Starts a session for the owner; returns its Set-Cookie header. */
export async function createSession(env: Pick<WebEnv, "OAUTH_KV">, user: { id: string; login: string }): Promise<string> {
  const id = randomToken();
  const session: WebSession = { githubId: user.id, login: user.login, created: new Date().toISOString() };
  await env.OAUTH_KV.put(await sessionKey(id), JSON.stringify(session), { expirationTtl: SESSION_TTL });
  return cookie(SESSION_COOKIE, id, SESSION_TTL, "Strict");
}

async function readSession(request: Request, env: WebEnv): Promise<{ id: string; session: WebSession } | null> {
  const id = readCookie(request, SESSION_COOKIE);
  if (!id || !/^[A-Za-z0-9_-]{20,100}$/.test(id)) return null;
  const session = (await env.OAUTH_KV.get(await sessionKey(id), "json")) as WebSession | null;
  // Checked against the configuration as it is now, not as it was at sign-in.
  if (!session || session.githubId !== env.ALLOWED_GITHUB_USER_ID.trim()) return null;
  return { id, session };
}

/** Writes must come from this app: no other site can make the browser send them. */
function assertSameOrigin(request: Request, env: WebEnv): void {
  if (request.method === "GET" || request.method === "HEAD") return;
  const site = request.headers.get("Sec-Fetch-Site");
  const allowed = site ? site === "same-origin" : request.headers.get("Origin") === new URL(baseUrl(env)).origin;
  if (!allowed) throw new HttpError(403, "Richiesta rifiutata: le modifiche possono partire solo da questa app.");
}

async function startLogin(env: WebEnv): Promise<Response> {
  const state = randomToken();
  const verifier = randomToken();
  await env.OAUTH_KV.put(`web-login:v1:${state}`, JSON.stringify({ verifier }), { expirationTtl: LOGIN_TTL });
  const headers = new Headers({ "Cache-Control": "no-store" });
  headers.set("Location", await githubAuthorizeUrl(env, `${baseUrl(env)}/callback`, state, verifier));
  // Ties the sign-in to this browser: GitHub's answer is accepted only together with this cookie.
  headers.append("Set-Cookie", cookie(LOGIN_COOKIE, state, LOGIN_TTL, "Lax"));
  return new Response(null, { status: 302, headers });
}

async function finishLogin(request: Request, env: WebEnv): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const back = (query: string, session?: string) => {
    const headers = new Headers({ Location: `/${query}`, "Cache-Control": "no-store" });
    headers.append("Set-Cookie", cookie(LOGIN_COOKIE, "", 0, "Lax"));
    if (session) headers.append("Set-Cookie", session);
    return new Response(null, { status: 302, headers });
  };
  const state = params.get("state") ?? "";
  if (params.get("error")) return back("?accesso=annullato");
  if (!state || state !== readCookie(request, LOGIN_COOKIE)) return back("?accesso=scaduto");
  const key = `web-login:v1:${state}`;
  const pending = (await env.OAUTH_KV.get(key, "json")) as { verifier?: string } | null;
  await env.OAUTH_KV.delete(key);
  const code = params.get("code");
  if (!pending?.verifier || !code) return back("?accesso=scaduto");

  const token = await exchangeCode(env, code, pending.verifier, `${baseUrl(env)}/callback`);
  const user = await fetchGithubUser(token);
  await revokeGithubToken(env, token); // only needed to learn who signed in
  if (String(user.id) !== env.ALLOWED_GITHUB_USER_ID.trim()) {
    console.warn(`Web sign-in refused for GitHub user ${user.login} (${user.id})`);
    return back("?accesso=negato");
  }
  return back("", await createSession(env, { id: String(user.id), login: user.login }));
}

// ---- the API ------------------------------------------------------------------

async function readJson(request: Request): Promise<Record<string, unknown>> {
  if (!(request.headers.get("Content-Type") ?? "").startsWith("application/json")) {
    throw new HttpError(415, "Formato della richiesta non valido.");
  }
  const body = (await request.json().catch(() => null)) as unknown;
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new HttpError(400, "Richiesta non valida.");
  return body as Record<string, unknown>;
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");

function webPath(input: unknown): string {
  try {
    return normalizePath(text(input));
  } catch {
    throw new HttpError(400, "Percorso non valido: usa lettere, numeri, spazi e . _ - ( ), con le cartelle separate da /.");
  }
}

/** Where a proposal's rule goes: the file it names, or the global rules. */
function proposalTarget(raw: string | null | undefined): string {
  const named = /([\p{L}\p{N}_./-]+\.md)\b/u.exec(raw ?? "")?.[1];
  if (!named) return CONTEXT_FILE;
  try {
    return normalizePath(named);
  } catch {
    return CONTEXT_FILE;
  }
}

function describeCommit(commit: CommitInfo) {
  const [subject = "", ...rest] = commit.message.split("\n");
  const via = rest.find((line) => line.startsWith("via: "))?.slice(5);
  const [label = "", ...client] = via ? via.split(" · ") : [commit.author];
  return {
    sha: commit.sha,
    date: commit.date,
    subject,
    label: label || commit.author,
    client: client.join(" · "),
    sensitive: rest.some((line) => line.startsWith(SENSITIVE_TRAILER)),
  };
}

/** Last 14 days of activity, oldest first. */
function activity(days: Record<string, number> | undefined, now = Date.now()): number[] {
  return Array.from({ length: ACTIVITY_DAYS }, (_, i) => {
    const day = new Date(now - (ACTIVITY_DAYS - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return days?.[day] ?? 0;
  });
}

function tokenExpiry(header: string | undefined): string | null {
  if (!header) return null;
  const time = Date.parse(header.trim().replace(/ UTC$/, "Z").replace(" ", "T"));
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

async function api(
  request: Request,
  url: URL,
  env: WebEnv,
  { id: sessionId, session }: { id: string; session: WebSession },
  options: WebOptions,
): Promise<Response> {
  const store = new GitHubStore({
    repo: env.MEMORY_REPO,
    branch: env.MEMORY_BRANCH,
    token: env.GITHUB_TOKEN,
    cache: env.OAUTH_KV,
    fetch: options.fetch,
  });
  const author: CommitAuthor = { name: session.login, email: `${session.githubId}+${session.login}@users.noreply.github.com` };
  const message = (reason: string, trailer?: string) =>
    `${oneLine(reason, 100)}\n\nvia: ${session.login} · web` + (trailer ? `\n${trailer}` : "");
  const query = url.searchParams;

  /** The owner gets the same guardrail as assistants, with the same way out. */
  const sensitiveTrailer = async (texts: string[], allow: unknown): Promise<string | undefined> => {
    const kind = texts.map(findSecret).find(Boolean);
    if (!kind) return undefined;
    const { blockSensitive } = await loadSettings(env.OAUTH_KV, env.PROTECTED_PATHS);
    if (allow === true) return `${SENSITIVE_TRAILER} overridden by the owner: ${kind}`;
    if (!blockSensitive) return `${SENSITIVE_TRAILER} disabled in settings: ${kind}`;
    throw new HttpError(422, "Il testo sembra contenere dati sensibili.", { sensitive: kind });
  };

  const removeEntry = async (proposalId: string, subject: (p: Proposal) => string): Promise<Proposal> => {
    for (let attempt = 1; ; attempt++) {
      const file = await store.read(PROPOSALS_FILE);
      const found = file ? await removeProposal(file.content, proposalId) : null;
      if (!file || !found) throw new HttpError(409, "La proposta è cambiata o è già stata gestita. Ricarica la pagina.");
      try {
        await store.put(PROPOSALS_FILE, found.content, {
          version: file.version,
          message: message(subject(found.proposal)),
          author,
        });
        return found.proposal;
      } catch (error) {
        // An assistant appended a proposal in between: read again and retry.
        if (!(error instanceof ConflictError) || attempt >= 3) throw error;
        store.invalidate();
      }
    }
  };

  switch (`${request.method} ${url.pathname}`) {
    case "GET /api/session":
      return json({
        login: session.login,
        githubId: session.githubId,
        repo: store.repo,
        branch: store.branch,
        mcpUrl: `${baseUrl(env)}/mcp`,
      });

    case "POST /api/logout": {
      await env.OAUTH_KV.delete(await sessionKey(sessionId));
      return json({ ok: true }, 200, new Headers({ "Set-Cookie": cookie(SESSION_COOKIE, "", 0, "Strict") }));
    }

    case "GET /api/memory": {
      const { commit, files } = await store.snapshot();
      const changes = await store.lastChanges();
      const { protectedPaths } = await loadSettings(env.OAUTH_KV, env.PROTECTED_PATHS);
      const proposals = files[PROPOSALS_FILE] ? (await parseProposals(files[PROPOSALS_FILE].content)).length : 0;
      return json({
        commit,
        proposals,
        files: Object.keys(files)
          .sort((a, b) => a.localeCompare(b))
          .map((path) => {
            const { content } = files[path]!;
            return {
              path,
              title: titleOf(content) || null,
              bytes: new TextEncoder().encode(content).byteLength,
              entries: content.match(/^### /gm)?.length ?? 0,
              updated: changes[path]?.date ?? null,
              updatedBy: changes[path]?.author ?? null,
              protected: isProtected(path, protectedPaths),
            };
          }),
      });
    }

    case "GET /api/file": {
      const path = webPath(query.get("path"));
      const file = await store.read(path);
      if (!file) throw new HttpError(404, "Questa nota non esiste, o è stata eliminata.");
      const { protectedPaths } = await loadSettings(env.OAUTH_KV, env.PROTECTED_PATHS);
      return json({ path, content: file.content, version: file.version, protected: isProtected(path, protectedPaths) });
    }

    case "PUT /api/file": {
      const body = await readJson(request);
      const path = webPath(body.path);
      const content = text(body.content);
      const version = text(body.version) || undefined;
      assertSize(content);
      const reason = oneLine(text(body.reason), 100) || `${version ? "Aggiorna" : "Crea"} ${path}`;
      const trailer = await sensitiveTrailer([content, reason], body.allowSensitive);
      const existing = await store.read(path);
      if (existing && !version) throw new HttpError(409, "Esiste già una nota con questo percorso.", { conflict: true });
      if (existing && existing.version !== version) throw new ConflictError("changed");
      if (!existing && version) throw new HttpError(409, "La nota non esiste più: forse è stata eliminata.", { conflict: true });
      if (existing?.content === content) return json({ path, version: existing.version, unchanged: true });
      const result = await store.put(path, content, { version, message: message(reason, trailer), author });
      return json({ path, version: result.version, commit: result.commit });
    }

    case "DELETE /api/file": {
      const path = webPath(query.get("path"));
      const version = query.get("version") ?? "";
      const existing = await store.read(path);
      if (!existing) throw new HttpError(404, "Questa nota non esiste, o è già stata eliminata.");
      if (existing.version !== version) throw new ConflictError("changed");
      const result = await store.remove(path, { version, message: message(`Elimina ${path}`), author });
      return json({ path, commit: result.commit });
    }

    case "GET /api/history": {
      const raw = query.get("path");
      const path = raw ? webPath(raw) : undefined;
      const limit = Math.min(100, Math.max(1, Number(query.get("limit")) || 20));
      return json({ commits: (await store.history(path, limit)).map(describeCommit) });
    }

    case "GET /api/search": {
      const words = (query.get("q") ?? "").trim();
      if (words.replace(/[^\p{L}\p{N}]/gu, "").length < 2) return json({ hits: [] });
      const { files } = await store.snapshot();
      const contents = new Map(Object.entries(files).map(([p, f]) => [p, f.content]));
      let hits: ReturnType<typeof searchFiles> = [];
      try {
        hits = searchFiles(contents, words, { limit: Math.min(25, Number(query.get("limit")) || 12) });
      } catch {
        hits = []; // a query without real words
      }
      return json({ hits: hits.map((h) => ({ ...h, title: titleOf(files[h.path]!.content) || null })) });
    }

    case "GET /api/proposals": {
      const { files } = await store.snapshot();
      const file = files[PROPOSALS_FILE];
      const pending = file ? await parseProposals(file.content) : [];
      const decided = (await store.history(PROPOSALS_FILE, 100))
        .map(describeCommit)
        .flatMap((c) => {
          if (c.subject.startsWith(APPROVED_PREFIX)) return [{ ...c, decision: "approved", rule: c.subject.slice(APPROVED_PREFIX.length) }];
          if (c.subject.startsWith(DISCARDED_PREFIX)) return [{ ...c, decision: "discarded", rule: c.subject.slice(DISCARDED_PREFIX.length) }];
          return [];
        });
      const context = files[CONTEXT_FILE];
      return json({
        pending: pending.map((proposal) => {
          const target = proposalTarget(proposal.target);
          const targetFile = files[target];
          return {
            ...proposal,
            target,
            section: rulesSectionTitle(target),
            line: formatRule(proposal),
            rules: targetFile ? rulesOf(targetFile.content, target) : [],
          };
        }),
        decided,
        globalRules: context ? rulesOf(context.content, CONTEXT_FILE) : [],
      });
    }

    case "POST /api/proposals/approve": {
      const body = await readJson(request);
      const proposalId = text(body.id);
      const file = await store.read(PROPOSALS_FILE);
      const found = file ? await removeProposal(file.content, proposalId) : null;
      if (!found) throw new HttpError(409, "La proposta è cambiata o è già stata gestita. Ricarica la pagina.");
      const target = text(body.target) ? webPath(body.target) : proposalTarget(found.proposal.target);
      if (target === PROPOSALS_FILE) throw new HttpError(400, "Una regola non può finire in proposte.md.");
      const line = oneLine(text(body.rule) || formatRule(found.proposal), 600);
      if (line.length < 3) throw new HttpError(400, "La regola è vuota.");
      const trailer = await sensitiveTrailer([line], body.allowSensitive);
      const summary = oneLine(line, 80);
      const current = await store.read(target);
      await store.put(target, insertRule(current?.content ?? "", target, line), {
        version: current?.version,
        message: message(`Nuova regola: ${summary}`, trailer),
        author,
      });
      await removeEntry(proposalId, () => `${APPROVED_PREFIX}${summary}`);
      return json({ target, line });
    }

    case "POST /api/proposals/discard": {
      const body = await readJson(request);
      const proposal = await removeEntry(text(body.id), (p) => `${DISCARDED_PREFIX}${oneLine(p.rule || "senza testo", 80)}`);
      return json({ discarded: proposal.id });
    }

    case "GET /api/connections": {
      const grants = await listGrants(env, session.githubId);
      const connections = await Promise.all(
        grants.map(async (grant) => {
          const meta = (grant.metadata ?? {}) as Record<string, unknown>;
          const usage = text(meta.connectionId) ? await readUsage(env.OAUTH_KV, text(meta.connectionId)) : null;
          return {
            id: grant.id,
            label: text(meta.label) || "Assistente",
            clientName: text(meta.clientName),
            canWrite: grant.scope.includes(SCOPE_WRITE),
            createdAt: new Date(grant.createdAt * 1000).toISOString(),
            lastUsed: usage?.last ?? null,
            activity: activity(usage?.days),
          };
        }),
      );
      connections.sort((a, b) => (b.lastUsed ?? b.createdAt).localeCompare(a.lastUsed ?? a.createdAt));
      return json({ mcpUrl: `${baseUrl(env)}/mcp`, connections });
    }

    case "POST /api/connections/revoke": {
      const body = await readJson(request);
      const grant = (await listGrants(env, session.githubId)).find((g) => g.id === text(body.id));
      if (!grant) throw new HttpError(404, "Questa connessione non esiste più.");
      await env.OAUTH_PROVIDER.revokeGrant(grant.id, session.githubId);
      const connectionId = text((grant.metadata as Record<string, unknown> | undefined)?.connectionId);
      if (connectionId) await forgetUsage(env.OAUTH_KV, connectionId);
      return json({ revoked: grant.id });
    }

    case "GET /api/settings": {
      const settings = await loadSettings(env.OAUTH_KV, env.PROTECTED_PATHS);
      const commits = (await store.history(undefined, 100)).map(describeCommit);
      return json({
        ...settings,
        repo: store.repo,
        branch: store.branch,
        lastChange: commits[0] ?? null,
        tokenExpiresAt: tokenExpiry(store.tokenExpiration),
        sensitiveExceptions: commits.filter((c) => c.sensitive),
      });
    }

    case "PUT /api/settings": {
      const body = await readJson(request);
      return json(await saveSettings(env.OAUTH_KV, body));
    }
  }
  return json({ error: "Non trovato." }, 404);
}

async function listGrants(env: WebEnv, userId: string) {
  const grants = [];
  let cursor: string | undefined;
  do {
    const page = await env.OAUTH_PROVIDER.listUserGrants(userId, { limit: 100, cursor });
    grants.push(...page.items);
    cursor = page.cursor;
  } while (cursor && grants.length < 1000);
  return grants;
}
