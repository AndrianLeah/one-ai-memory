/**
 * The web interface's server side.
 *
 *   GET  /login          sign in with GitHub (only the owner's account)
 *   GET  /callback       back from GitHub: start a session (shared with the
 *                        assistants' sign-in: the web's state starts with "w.")
 *   /api/*               the JSON API the single-page app calls (versions and
 *                        updates: src/version.ts, src/update.ts)
 *
 * The app itself (web/, built into dist/web) is served as static assets.
 * A session is a random id in an HttpOnly, Secure, SameSite=Strict cookie;
 * KV keeps only its hash. Every write must also come from this origin.
 * The owner writes as themself and may change protected files: protection
 * only applies to assistants.
 */

import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider";
import { type ConfigEnv, type Lang, loadRuntime, type Runtime } from "./config.ts";
import { type Env, SCOPE_WRITE } from "./env.ts";
import { GithubAccessError } from "./githubapp.ts";
import { assertSize, findSecret, MAX_RULE_LENGTH, MemoryError, normalizePath, oneLine, singleLine } from "./guard.ts";
import { htmlHeaders, messagePage } from "./html.ts";
import { HttpError, pickLang, t } from "./i18n.ts";
import {
  alreadySays,
  decisionOf,
  defaultGroup,
  findItem,
  formatRule,
  groupsOf,
  insertLine,
  linesOf,
  type Proposal,
  type ProposalKind,
  parseProposals,
  REASON_TRAILER,
  reasonOf,
  removeItem,
  removeProposal,
  replaceItem,
  rulesSectionTitle,
  sectionByName,
  sectionsOf,
  similarRule,
} from "./proposals.ts";
import { effectiveMode, forgetAccess, parseFolders, parseMode, readAccess, saveAccess } from "./access.ts";
import { backlinksOf, healthOf, importLines, projectsOf } from "./health.ts";
import { forgetName, MAX_NAME, readName, saveName } from "./names.ts";
import { searchFiles, statusOf, titleOf } from "./search.ts";
import {
  deleteIndex,
  hybridSearch,
  refreshAfter,
  refreshIndex,
  type Semantic,
  type SemanticDeps,
  type SemanticKV,
  semanticStatus,
  STEP_FILL,
} from "./semantic.ts";
import { loadSettings, saveSettings } from "./settings.ts";
import { exchangeCode, fetchGithubUser, githubAuthorizeUrl, type OAuthClient, randomToken, revokeGithubToken, SignInError } from "./signin.ts";
import { type AppKV, type CommitAuthor, type CommitInfo, ConflictError, GitHubStore, type StoreOptions } from "./store.ts";
import { LAYOUTS, memoryLangOf, proposalsFileOf } from "./templates.ts";
import { CONTEXT_FILE, CONTEXT_LIMIT, INDEX_LIMIT, isProtected, memoryContextText } from "./tools.ts";
import { runUpdate } from "./update.ts";
import { createToken, listTokens, MAX_TOKENS, regenerateToken, revokeToken } from "./tokens.ts";
import { chatsOver, forgetUsage, readUsage } from "./usage.ts";
import { versionState } from "./version.ts";

export type WebEnv = ConfigEnv &
  Pick<Env, "PROTECTED_PATHS" | "INSTALL_SOURCE"> & {
    OAUTH_KV: AppKV;
    OAUTH_PROVIDER: Pick<OAuthHelpers, "listUserGrants" | "revokeGrant">;
  };

export interface WebOptions {
  /** GitHub API fetch: tests and the local demo pass an in-memory GitHub. */
  fetch?: StoreOptions["fetch"];
  /** The configuration, when the caller already loaded it. */
  runtime?: Runtime;
  /** Keeps background work (the search index) alive after the response. */
  waitUntil?: (promise: Promise<unknown>) => void;
  /** Search by meaning: the Worker's entry passes it when the Worker has Workers AI. */
  semantic?: SemanticDeps;
}

/** What a request did with the memory, so the search index can follow it after the response. */
interface StoreTrack {
  store?: GitHubStore;
  changed: boolean;
}

export interface WebSession {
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

export { HttpError };

/** The web sign-in's states start with this; the assistants' (made by the OAuth library) never contain a dot. */
const WEB_STATE = "w.";

/**
 * Requests this module answers. Both sign-ins come back to /callback, because
 * a GitHub app may accept only its exact callback URL: the web interface's is
 * told apart by its state, so it still lands here when the login cookie has
 * expired (and then says so).
 */
export function isWebRoute(request: Request): boolean {
  const url = new URL(request.url);
  if (url.pathname === "/login" || url.pathname.startsWith("/api/")) return true;
  return url.pathname === "/callback" && (url.searchParams.get("state") ?? "").startsWith(WEB_STATE);
}

export async function handleWeb(request: Request, env: WebEnv, options: WebOptions = {}): Promise<Response> {
  const url = new URL(request.url);
  const lang = pickLang(request);
  try {
    const rt = options.runtime ?? (await loadRuntime(env, request.url, { fetch: options.fetch }));
    if (url.pathname === "/login" && request.method === "GET") return await startLogin(env, rt, lang);
    if (url.pathname === "/callback" && request.method === "GET") return await finishLogin(request, env, rt);
    if (!url.pathname.startsWith("/api/")) return json({ error: t(lang, "notFound") }, 404);
    assertSameOrigin(request, rt);
    const session = await readSession(request, env, rt.allowedUserId);
    if (!session) return json({ error: t(lang, "signIn"), signedOut: true, setup: !rt.ready }, 401);
    if (!rt.ready) return json({ error: t(lang, "notReady"), setup: true }, 503);
    const track: StoreTrack = { changed: false };
    try {
      return await api(request, url, env, rt, lang, session, options, track);
    } finally {
      await followIndex(env, options, track);
    }
  } catch (error) {
    return errorResponse(error, lang);
  }
}

/** A rule as one line: refused past MAX_RULE_LENGTH, never cut, so its When and Why can't be lost. */
function ruleLine(text: string): string {
  const line = singleLine(text);
  if (line.length > MAX_RULE_LENGTH) throw new HttpError(400, "ruleTooLong", { length: String(line.length), max: String(MAX_RULE_LENGTH) });
  return line;
}

/** Search by meaning for this Worker, when it has Workers AI and the owner left it on. */
async function semanticFor(env: WebEnv, options: WebOptions): Promise<Semantic | null> {
  if (!options.semantic) return null;
  const { semanticSearch } = await loadSettings(env.OAUTH_KV, env.PROTECTED_PATHS);
  return semanticSearch ? { ...options.semantic, kv: env.OAUTH_KV as unknown as SemanticKV } : null;
}

/** After a request that read or changed the memory: a step of the search index when it is due, after the response. */
async function followIndex(env: WebEnv, options: WebOptions, track: StoreTrack): Promise<void> {
  const store = track.store;
  if (!store || !(track.changed || store.used)) return;
  const semantic = await semanticFor(env, options);
  if (!semantic) return;
  const step = refreshAfter(semantic, () => store.snapshot());
  if (options.waitUntil) options.waitUntil(step);
  else await step;
}

export function errorResponse(error: unknown, lang: Lang): Response {
  if (error instanceof HttpError) {
    const values = Object.fromEntries(Object.entries(error.extra).filter((e): e is [string, string] => typeof e[1] === "string"));
    return json({ error: t(lang, error.key, values), code: error.key, ...error.extra }, error.status);
  }
  if (error instanceof GithubAccessError) {
    console.warn("GitHub refused the app's access", error.message);
    return json({ error: t(lang, "githubRefused"), code: "githubRefused" }, 503);
  }
  if (error instanceof ConflictError) return json({ error: t(lang, "conflict"), conflict: true }, 409);
  if (error instanceof MemoryError) return json({ error: error.message }, 400);
  if (error instanceof SignInError) {
    return new Response(messagePage(lang, t(lang, "signInFailed"), error.message), { status: 502, headers: htmlHeaders() });
  }
  console.error("Web request failed", error);
  return json({ error: t(lang, "unexpected") }, 500);
}

// ---- sessions and sign-in -----------------------------------------------------

export function json(body: unknown, status = 200, headers?: Headers): Response {
  const h = headers ?? new Headers();
  h.set("Content-Type", "application/json; charset=utf-8");
  h.set("Cache-Control", "no-store");
  h.set("X-Content-Type-Options", "nosniff");
  return new Response(JSON.stringify(body), { status, headers: h });
}

export function cookie(name: string, value: string, maxAge: number, sameSite: "Strict" | "Lax"): string {
  return `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=${sameSite}`;
}

export function readCookie(request: Request, name: string): string | null {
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

/** The signed-in owner, checked against the configuration as it is now, not as it was at sign-in. */
export async function readSession(
  request: Request,
  env: Pick<WebEnv, "OAUTH_KV">,
  allowedUserId: string | null,
): Promise<{ id: string; session: WebSession } | null> {
  const id = readCookie(request, SESSION_COOKIE);
  if (!id || !allowedUserId || !/^[A-Za-z0-9_-]{20,100}$/.test(id)) return null;
  const session = (await env.OAUTH_KV.get(await sessionKey(id), "json")) as WebSession | null;
  if (!session || session.githubId !== allowedUserId) return null;
  return { id, session };
}

/** Writes must come from this app: no other site can make the browser send them. */
export function assertSameOrigin(request: Request, rt: Pick<Runtime, "baseUrl">): void {
  if (request.method === "GET" || request.method === "HEAD") return;
  const site = request.headers.get("Sec-Fetch-Site");
  const allowed = site ? site === "same-origin" : request.headers.get("Origin") === new URL(rt.baseUrl).origin;
  if (!allowed) throw new HttpError(403, "crossSite");
}

/**
 * What a sign-in started by the setup wizard already knows: the app it just
 * created and its owner. Kept with the sign-in, so finishing it doesn't depend
 * on reading the installation back from KV (which may lag behind).
 */
export interface LoginPin {
  oauth: OAuthClient;
  allowedUserId: string;
  baseUrl: string;
}

interface PendingLogin {
  verifier?: string;
  pin?: LoginPin;
}

export async function startLogin(env: Pick<WebEnv, "OAUTH_KV">, rt: Runtime, lang: Lang, pin?: LoginPin): Promise<Response> {
  const oauth = pin?.oauth ?? rt.oauth;
  const baseUrl = pin?.baseUrl ?? rt.baseUrl;
  if (!oauth) {
    return new Response(messagePage(lang, t(lang, "notSetUp"), t(lang, "notSetUpText")), { status: 409, headers: htmlHeaders() });
  }
  const state = `${WEB_STATE}${randomToken()}`;
  const verifier = randomToken();
  const pending: PendingLogin = { verifier, pin };
  await env.OAUTH_KV.put(`web-login:v1:${state}`, JSON.stringify(pending), { expirationTtl: LOGIN_TTL });
  const headers = new Headers({ "Cache-Control": "no-store" });
  headers.set("Location", await githubAuthorizeUrl(oauth, `${baseUrl}/callback`, state, verifier));
  // Ties the sign-in to this browser: GitHub's answer is accepted only together with this cookie.
  headers.append("Set-Cookie", cookie(LOGIN_COOKIE, state, LOGIN_TTL, "Lax"));
  return new Response(null, { status: 302, headers });
}

async function finishLogin(request: Request, env: WebEnv, rt: Runtime): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const back = (query: string, session?: string) => {
    const headers = new Headers({ Location: `/${query}`, "Cache-Control": "no-store" });
    headers.append("Set-Cookie", cookie(LOGIN_COOKIE, "", 0, "Lax"));
    if (session) headers.append("Set-Cookie", session);
    return new Response(null, { status: 302, headers });
  };
  const state = params.get("state") ?? "";
  if (params.get("error")) return back("?signin=cancelled");
  if (!state || state !== readCookie(request, LOGIN_COOKIE)) return back("?signin=expired");
  const key = `web-login:v1:${state}`;
  const pending = (await env.OAUTH_KV.get(key, "json")) as PendingLogin | null;
  await env.OAUTH_KV.delete(key);
  const code = params.get("code");
  const oauth = pending?.pin?.oauth ?? rt.oauth;
  const allowedUserId = pending?.pin?.allowedUserId ?? rt.allowedUserId;
  const baseUrl = pending?.pin?.baseUrl ?? rt.baseUrl;
  if (!pending?.verifier || !code || !oauth) return back("?signin=expired");

  const token = await exchangeCode(oauth, code, pending.verifier, `${baseUrl}/callback`);
  const user = await fetchGithubUser(token);
  await revokeGithubToken(oauth, token); // only needed to learn who signed in
  if (!allowedUserId || String(user.id) !== allowedUserId) {
    console.warn(`Web sign-in refused for GitHub user ${user.login} (${user.id})`);
    return back("?signin=denied");
  }
  return back("", await createSession(env, { id: String(user.id), login: user.login }));
}

// ---- the API ------------------------------------------------------------------

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  if (!(request.headers.get("Content-Type") ?? "").startsWith("application/json")) throw new HttpError(415, "badFormat");
  const body = (await request.json().catch(() => null)) as unknown;
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new HttpError(400, "badRequest");
  return body as Record<string, unknown>;
}

export const text = (value: unknown): string => (typeof value === "string" ? value : "");

/** How many changes a page of the activity holds. */
const ACTIVITY_PAGE = 30;

function commitId(input: unknown): string {
  const sha = text(input);
  if (!/^[0-9a-f]{7,64}$/.test(sha)) throw new HttpError(400, "invalidRequest");
  return sha;
}

function webPath(input: unknown): string {
  try {
    return normalizePath(text(input));
  } catch {
    throw new HttpError(400, "badPath");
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
  rt: Runtime,
  lang: Lang,
  { id: sessionId, session }: { id: string; session: WebSession },
  options: WebOptions,
  track: StoreTrack = { changed: false },
): Promise<Response> {
  // Created on first use: signing out, the session and the connections work even when GitHub refuses a token.
  let memo: GitHubStore | undefined;
  const getStore = async (): Promise<GitHubStore> =>
    (memo ??= track.store =
      new GitHubStore({
        repo: rt.repo!,
        branch: rt.branch,
        token: await rt.githubToken(),
        cache: env.OAUTH_KV,
        fetch: options.fetch,
        access: rt.access.kind,
        onChange: () => {
          track.changed = true;
        },
      }));
  const memoryPaths = async () => Object.keys((await (await getStore()).snapshot()).files);
  /**
   * The language the memory is written in: commit subjects and new rules follow it.
   * The wizard stores it; in manual mode the memory's own file names tell it, else
   * English. Asked only by the routes that need it, from the request's one snapshot.
   */
  let memLangFound: Lang | undefined;
  const memoryLang = async (): Promise<Lang> =>
    (memLangFound ??= rt.installation?.lang ?? memoryLangOf(await memoryPaths()) ?? "en");
  const author: CommitAuthor = { name: session.login, email: `${session.githubId}+${session.login}@users.noreply.github.com` };
  const message = (reason: string, trailer?: string) =>
    `${oneLine(reason, 100)}\n\nvia: ${session.login} · web` + (trailer ? `\n${trailer}` : "");
  const query = url.searchParams;
  const githubFetch = options.fetch ?? ((input: string, init?: RequestInit) => fetch(input, init));
  const proposalsFile = async () => proposalsFileOf(await memoryPaths(), await memoryLang());

  /** The owner gets the same guardrail as assistants, with the same way out. */
  const sensitiveTrailer = async (texts: string[], allow: unknown): Promise<string | undefined> => {
    const kind = texts.map(findSecret).find(Boolean);
    if (!kind) return undefined;
    const { blockSensitive } = await loadSettings(env.OAUTH_KV, env.PROTECTED_PATHS);
    if (allow === true) return `${SENSITIVE_TRAILER} overridden by the owner: ${kind}`;
    if (!blockSensitive) return `${SENSITIVE_TRAILER} disabled in settings: ${kind}`;
    throw new HttpError(422, "sensitive", { sensitive: kind });
  };

  const removeEntry = async (file: string, proposalId: string, subject: (p: Proposal) => string, trailer?: string): Promise<Proposal> => {
    const store = await getStore();
    for (let attempt = 1; ; attempt++) {
      const current = await store.read(file);
      const found = current ? await removeProposal(current.content, proposalId) : null;
      if (!current || !found) throw new HttpError(409, "proposalChanged");
      try {
        await store.put(file, found.content, { version: current.version, message: message(subject(found.proposal), trailer), author });
        return found.proposal;
      } catch (error) {
        // An assistant appended a proposal in between: read again and retry.
        if (!(error instanceof ConflictError) || attempt >= 3) throw error;
        store.invalidate();
      }
    }
  };

  const route = `${request.method} ${url.pathname}`;
  switch (route) {
    case "GET /api/session":
      return json({
        login: session.login,
        githubId: session.githubId,
        repo: rt.repo,
        branch: rt.branch,
        mcpUrl: `${rt.baseUrl}/mcp`,
        // The session must load even when GitHub refuses the token: English then.
        memoryLang: await memoryLang().catch((): Lang => "en"),
        mode: rt.mode,
      });

    case "POST /api/logout": {
      await env.OAUTH_KV.delete(await sessionKey(sessionId));
      return json({ ok: true }, 200, new Headers({ "Set-Cookie": cookie(SESSION_COOKIE, "", 0, "Strict") }));
    }

    case "GET /api/connections": {
      const owned = await connectionsOf(env, session);
      const connections = await Promise.all(
        owned.map(async (connection) => {
          const connectionId = connection.connectionId || undefined;
          const usage = connectionId ? await readUsage(env.OAUTH_KV, connectionId) : null;
          const renamed = await readName(env.OAUTH_KV, connectionId);
          const access = await readAccess(env.OAUTH_KV, connectionId);
          return {
            id: connection.id,
            kind: connection.kind,
            label: renamed || connection.label || "AI",
            clientName: connection.clientName,
            canWrite: connection.granted,
            mode: effectiveMode(connection.granted, access),
            folders: access?.folders ?? null,
            createdAt: connection.createdAt,
            lastUsed: usage?.last ?? null,
            activity: activity(usage?.days),
            chats: chatsOver(usage?.chats, ACTIVITY_DAYS),
            lastLoaded: usage?.lastLoaded ?? null,
          };
        }),
      );
      connections.sort((a, b) => (b.lastUsed ?? b.createdAt).localeCompare(a.lastUsed ?? a.createdAt));
      return json({ mcpUrl: `${rt.baseUrl}/mcp`, connections });
    }

    // A token for a cloud agent (src/tokens.ts): the only time it leaves the server.
    case "POST /api/connections/tokens": {
      const body = await readJson(request);
      const label = oneLine(text(body.label), MAX_NAME);
      if (!label) throw new HttpError(400, "connectionNameEmpty");
      const created = await createToken(env.OAUTH_KV, { githubId: session.githubId, login: session.login }, label);
      if (!created) throw new HttpError(400, "tooManyTokens", { max: String(MAX_TOKENS) });
      return json({ id: created.connectionId, label, token: created.token });
    }

    // A new token for a token connection whose agent lost its own: the old one stops working,
    // the connection (name, access, history) stays. Shown once, like a new token.
    case "POST /api/connections/regenerate": {
      const body = await readJson(request);
      const connection = await connectionOf(env, session, text(body.id));
      if (connection?.kind !== "token") throw new HttpError(404, "connectionGone");
      const token = await regenerateToken(env.OAUTH_KV, connection.connectionId);
      if (!token) throw new HttpError(404, "connectionGone");
      return json({ id: connection.id, token });
    }

    case "POST /api/connections/revoke": {
      const body = await readJson(request);
      const connection = await connectionOf(env, session, text(body.id));
      if (!connection) throw new HttpError(404, "connectionGone");
      await connection.revoke();
      const { connectionId } = connection;
      if (connectionId) {
        await Promise.all([forgetUsage(env.OAUTH_KV, connectionId), forgetName(env.OAUTH_KV, connectionId), forgetAccess(env.OAUTH_KV, connectionId)]);
      }
      return json({ revoked: connection.id });
    }

    // A new name for a connection: shown here and written into its next commits.
    case "POST /api/connections/rename": {
      const body = await readJson(request);
      const connection = await connectionOf(env, session, text(body.id));
      if (!connection?.connectionId) throw new HttpError(404, "connectionGone");
      const label = oneLine(text(body.label), MAX_NAME);
      if (!label) throw new HttpError(400, "connectionNameEmpty");
      await saveName(env.OAUTH_KV, connection.connectionId, label);
      return json({ id: connection.id, label });
    }

    /** What a connection may do and which notes it sees: never more than its consent granted. */
    case "POST /api/connections/access": {
      const body = await readJson(request);
      const connection = await connectionOf(env, session, text(body.id));
      const connectionId = connection?.connectionId;
      if (!connection || !connectionId) throw new HttpError(404, "connectionGone");
      const mode = parseMode(body.mode);
      if (!mode) throw new HttpError(400, "invalidRequest");
      if (mode !== "read" && !connection.granted) throw new HttpError(400, "connectAgain");
      let folders: string[] | null;
      try {
        folders = parseFolders(body.folders);
      } catch {
        throw new HttpError(400, "invalidRequest");
      }
      await saveAccess(env.OAUTH_KV, connectionId, { mode, folders });
      return json({ id: connection.id, mode, folders });
    }

    /** The text a connection receives from memory_context: as it would now, or with the access being chosen (mode, folders). */
    case "GET /api/connections/preview": {
      const connection = await connectionOf(env, session, query.get("id") ?? "");
      if (!connection) throw new HttpError(404, "connectionGone");
      const connectionId = connection.connectionId || undefined;
      const [access, renamed, settings] = await Promise.all([
        readAccess(env.OAUTH_KV, connectionId),
        readName(env.OAUTH_KV, connectionId),
        loadSettings(env.OAUTH_KV, env.PROTECTED_PATHS),
      ]);
      let draft = access;
      if (query.has("mode")) {
        const mode = parseMode(query.get("mode"));
        if (!mode) throw new HttpError(400, "invalidRequest");
        try {
          draft = { mode, folders: parseFolders(query.has("folders") ? JSON.parse(query.get("folders")!) : null) };
        } catch {
          throw new HttpError(400, "invalidRequest");
        }
      }
      const mode = effectiveMode(connection.granted, draft);
      const layout = LAYOUTS[await memoryLang()];
      const preview = await memoryContextText(await getStore(), {
        githubId: session.githubId,
        login: session.login,
        label: renamed || connection.label || "AI",
        clientName: connection.clientName,
        canWrite: mode !== "read",
        proposeOnly: mode === "propose",
        folders: draft?.folders ?? null,
        protectedPaths: settings.protectedPaths,
        blockSensitive: settings.blockSensitive,
        noteSizeLimit: settings.noteSizeLimit,
        noteSizeMode: settings.noteSizeMode,
        proposalsFile: await proposalsFile(),
        projectsFolder: layout.projects,
        lessonsFile: layout.lessons,
        journalFolder: layout.journal,
        projectTemplate: layout.projectTemplate,
      });
      return json({ text: preview, bytes: new TextEncoder().encode(preview).byteLength });
    }

    case "PUT /api/settings": {
      const body = await readJson(request);
      const before = await loadSettings(env.OAUTH_KV, env.PROTECTED_PATHS);
      const saved = await saveSettings(env.OAUTH_KV, body, before);
      // Turned off: the vectors go. Turned back on, the index fills again from Settings.
      if (before.semanticSearch && !saved.semanticSearch) await deleteIndex(env.OAUTH_KV as unknown as SemanticKV);
      return json(saved);
    }

    // Versions and updates don't need the memory: they work even when GitHub refuses its token.
    case "GET /api/version":
    case "POST /api/version/check":
      return json(
        await versionState(env.OAUTH_KV, rt, lang, githubFetch, {
          force: route === "POST /api/version/check",
          terminal: env.INSTALL_SOURCE?.trim() === "terminal",
          hostname: url.hostname,
        }),
      );

    case "POST /api/update": {
      const body = await readJson(request);
      if (!rt.installation) throw new HttpError(409, "updateNotLinked");
      return json(
        await runUpdate({ kv: env.OAUTH_KV, installation: rt.installation, fetch: githubFetch, author, login: session.login }, text(body.version)),
      );
    }
  }

  const store = await getStore();
  switch (route) {
    case "GET /api/memory": {
      const { commit, files } = await store.snapshot();
      const changes = await store.lastChanges();
      const { protectedPaths } = await loadSettings(env.OAUTH_KV, env.PROTECTED_PATHS);
      const pFile = await proposalsFile();
      const proposals = files[pFile] ? (await parseProposals(files[pFile].content)).length : 0;
      return json({
        commit,
        proposals,
        proposalsFile: pFile,
        files: Object.keys(files)
          .sort((a, b) => a.localeCompare(b))
          .map((path) => {
            const { content } = files[path]!;
            return {
              path,
              title: titleOf(content) || null,
              status: statusOf(content),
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
      if (!file) throw new HttpError(404, "noteMissing");
      const { protectedPaths } = await loadSettings(env.OAUTH_KV, env.PROTECTED_PATHS);
      return json({ path, content: file.content, version: file.version, protected: isProtected(path, protectedPaths) });
    }

    case "PUT /api/file": {
      const body = await readJson(request);
      const path = webPath(body.path);
      const content = text(body.content);
      const version = text(body.version) || undefined;
      assertSize(content);
      const reason = oneLine(text(body.reason), 100) || `${t(await memoryLang(), version ? "update" : "create")} ${path}`;
      const trailer = await sensitiveTrailer([content, reason], body.allowSensitive);
      const existing = await store.read(path);
      if (existing && !version) throw new HttpError(409, "noteExists", { conflict: true });
      if (existing && existing.version !== version) throw new ConflictError("changed");
      if (!existing && version) throw new HttpError(409, "noteGone", { conflict: true });
      if (existing?.content === content) return json({ path, version: existing.version, unchanged: true });
      const result = await store.put(path, content, { version, message: message(reason, trailer), author });
      return json({ path, version: result.version, commit: result.commit });
    }

    case "DELETE /api/file": {
      const path = webPath(query.get("path"));
      const version = query.get("version") ?? "";
      const existing = await store.read(path);
      if (!existing) throw new HttpError(404, "noteMissing");
      if (existing.version !== version) throw new ConflictError("changed");
      const result = await store.remove(path, { version, message: message(`${t(await memoryLang(), "delete")} ${path}`), author });
      return json({ path, commit: result.commit });
    }

    /**
     * One line of a note, from the note's own page: a rule added to a group, changed or
     * deleted from its card, a next step ticked. The version keeps the line numbers true.
     */
    case "POST /api/line": {
      const body = await readJson(request);
      const path = webPath(body.path);
      const memLang = await memoryLang();
      const existing = await store.read(path);
      if (!existing) throw new HttpError(404, "noteMissing");
      if (existing.version !== text(body.version)) throw new ConflictError("changed");
      const lines = existing.content.split("\n");
      const at = Number(body.line);
      const item = sectionsOf(existing.content)
        .flatMap((s) => s.items)
        .find((i) => i.start === at);
      let next: string;
      let subject: string;
      let trailer: string | undefined;
      switch (body.op) {
        case "tick": {
          const task = /^(\s*(?:[-*+]|\d+\.)\s+\[)([ xX])(\]\s*)(.*)$/.exec(lines[at] ?? "");
          if (!task) throw new HttpError(409, "ruleGone");
          lines[at] = `${task[1]}${body.done === true ? "x" : " "}${task[3]}${task[4]}`;
          next = lines.join("\n");
          subject = `${t(memLang, body.done === true ? "taskDone" : "taskReopened")}: ${oneLine(task[4]!, 80)}`;
          break;
        }
        case "add":
        case "change": {
          const line = ruleLine(formatRule({ rule: text(body.rule), when: text(body.when) || null, why: text(body.why) || null }, memLang));
          if (text(body.rule).trim().length < 3) throw new HttpError(400, "ruleEmpty");
          trailer = await sensitiveTrailer([line], body.allowSensitive);
          if (body.op === "change") {
            if (!item) throw new HttpError(409, "ruleGone");
            next = replaceItem(existing.content, item, line);
            subject = `${t(memLang, "ruleChanged")}: ${oneLine(line, 80)}`;
          } else {
            next = insertLine(existing.content, path, line, text(body.group) || null, memLang);
            subject = `${t(memLang, "newRule")}: ${oneLine(line, 80)}`;
          }
          break;
        }
        case "remove": {
          if (!item) throw new HttpError(409, "ruleGone");
          next = removeItem(existing.content, item);
          subject = `${t(memLang, "ruleRemoved")}: ${oneLine(item.text, 80)}`;
          break;
        }
        default:
          throw new HttpError(400, "invalidRequest");
      }
      const result = await store.put(path, next, { version: existing.version, message: message(subject, trailer), author });
      return json({ path, version: result.version, commit: result.commit });
    }

    /** Rename or move a note: the new file, then the old one deleted (two commits; the history stays on GitHub). */
    case "POST /api/move": {
      const body = await readJson(request);
      const from = webPath(body.from);
      const to = webPath(body.to);
      const memLang = await memoryLang();
      if (from === to) return json({ path: to });
      if (from === CONTEXT_FILE || from === (await proposalsFile())) throw new HttpError(400, "cannotMove");
      const existing = await store.read(from);
      if (!existing) throw new HttpError(404, "noteMissing");
      if (existing.version !== text(body.version)) throw new ConflictError("changed");
      if (await store.read(to)) throw new HttpError(409, "noteExists", { conflict: true });
      const subject = `${t(memLang, "move")} ${from} → ${to}`;
      const created = await store.put(to, existing.content, { message: message(subject), author });
      await store.remove(from, { version: existing.version, message: message(subject), author });
      return json({ path: to, version: created.version });
    }

    /** The owner's day: what waits for them, the projects and their next steps, and what needs care. */
    case "GET /api/today": {
      const { files } = await store.snapshot();
      const [changes, settings, pFile, memLang] = await Promise.all([
        store.lastChanges(),
        loadSettings(env.OAUTH_KV, env.PROTECTED_PATHS),
        proposalsFile(),
        memoryLang(),
      ]);
      const layout = LAYOUTS[memLang];
      // What a connection with full access loads at the start of each chat: the memory's weight in a conversation.
      const context = await memoryContextText(store, {
        githubId: session.githubId,
        login: session.login,
        label: "AI",
        clientName: "",
        canWrite: true,
        protectedPaths: settings.protectedPaths,
        blockSensitive: settings.blockSensitive,
        noteSizeLimit: settings.noteSizeLimit,
        noteSizeMode: settings.noteSizeMode,
        proposalsFile: pFile,
        projectsFolder: layout.projects,
        lessonsFile: layout.lessons,
        journalFolder: layout.journal,
        projectTemplate: layout.projectTemplate,
      });
      return json({
        proposals: files[pFile] ? (await parseProposals(files[pFile].content)).length : 0,
        projects: projectsOf(files, changes),
        contextBytes: new TextEncoder().encode(context).byteLength,
        contextPercent: Math.round(((files[CONTEXT_FILE]?.content.length ?? 0) / CONTEXT_LIMIT) * 100),
        issues: healthOf(files, changes, { context: CONTEXT_LIMIT, index: INDEX_LIMIT, note: settings.noteSizeLimit }),
      });
    }

    case "GET /api/links": {
      const path = webPath(query.get("path"));
      return json({ backlinks: backlinksOf(path, (await store.snapshot()).files) });
    }

    /**
     * Memories pasted from another assistant, one per line, become proposals for context.md:
     * the owner files, rewords or discards each on the Proposals page. Lines context.md already
     * says, and lines that look like secrets, are left out.
     */
    case "POST /api/import": {
      const body = await readJson(request);
      const source = oneLine(text(body.source), 40) || "?";
      const lines = importLines(text(body.text));
      if (!lines.length) throw new HttpError(400, "importEmpty");
      const { files } = await store.snapshot();
      const context = files[CONTEXT_FILE]?.content ?? "";
      let duplicates = 0;
      let sensitive = 0;
      const kept = lines.filter((line) => {
        if (findSecret(line)) return (sensitive++, false);
        if (alreadySays(context, line)) return (duplicates++, false);
        return true;
      });
      if (kept.length) {
        const memLang = await memoryLang();
        const { rule, target: where } = LAYOUTS[memLang].labels;
        const date = new Date().toISOString().slice(0, 10);
        const entries = kept.map((line) => `### ${date} · Import (${source})\n\n- ${rule}${LAYOUTS[memLang].colon}${line}\n- ${where}${LAYOUTS[memLang].colon}\`${CONTEXT_FILE}\``).join("\n\n");
        await store.append(await proposalsFile(), entries, { message: message(`${t(memLang, "imported")}: ${kept.length} · ${source}`), author });
      }
      return json({ added: kept.length, duplicates, sensitive });
    }

    case "GET /api/activity": {
      const page = Math.max(1, Math.min(50, Number(query.get("page")) || 1));
      const commits = (await store.history(undefined, ACTIVITY_PAGE, page)).map(describeCommit);
      return json({ commits, more: commits.length === ACTIVITY_PAGE });
    }

    case "GET /api/commit": {
      const sha = commitId(query.get("sha"));
      const detail = await store.commit(sha);
      return json({ ...describeCommit(detail), parent: detail.parent, files: detail.files });
    }

    /**
     * Undo one change: every file it touched goes back to how it was before, as new
     * commits. Refused, with nothing written, when one of them changed since.
     */
    case "POST /api/revert": {
      const body = await readJson(request);
      const detail = await store.commit(commitId(body.sha));
      if (!detail.parent) throw new HttpError(400, "cannotRevert");
      const touched = detail.files.flatMap((f) => (f.status === "renamed" && f.previous ? [f.path, f.previous] : [f.path])).filter((p) => /\.md$/i.test(p));
      const plan = [];
      for (const path of touched) {
        const [after, before, current] = await Promise.all([store.readAt(path, detail.sha), store.readAt(path, detail.parent), store.read(path)]);
        if ((current?.content ?? null) !== after) throw new HttpError(409, "changedSince", { conflict: true, path });
        plan.push({ path, before, current });
      }
      const memLang = await memoryLang();
      const subject = `${t(memLang, "undo")}: ${oneLine(detail.message.split("\n")[0] ?? "", 80)}`;
      for (const { path, before, current } of plan) {
        if (before === null && current) await store.remove(path, { version: current.version, message: message(subject), author });
        else if (before !== null) await store.put(path, before, { version: current?.version, message: message(subject), author });
      }
      return json({ paths: plan.map((p) => p.path) });
    }

    /** Puts a note back as it was right after one of its changes. */
    case "POST /api/restore": {
      const body = await readJson(request);
      const path = webPath(body.path);
      const sha = commitId(body.sha);
      const content = await store.readAt(path, sha);
      if (content === null) throw new HttpError(404, "noteMissing");
      const existing = await store.read(path);
      if (existing && existing.version !== text(body.version)) throw new ConflictError("changed");
      if (existing?.content === content) return json({ path, version: existing.version, unchanged: true });
      const result = await store.put(path, content, {
        version: existing?.version,
        message: message(`${t(await memoryLang(), "restore")} ${path} (${sha.slice(0, 7)})`),
        author,
      });
      return json({ path, version: result.version });
    }

    case "GET /api/history": {
      const raw = query.get("path");
      const path = raw ? webPath(raw) : undefined;
      const limit = Math.min(100, Math.max(1, Number(query.get("limit")) || 20));
      return json({ commits: (await store.history(path, limit)).map(describeCommit) });
    }

    case "GET /api/search": {
      const words = (query.get("q") ?? "").trim();
      if (words.replace(/[^\p{L}\p{N}]/gu, "").length < 2) return json({ hits: [], mode: "keyword" });
      const { files } = await store.snapshot();
      const contents = new Map(Object.entries(files).map(([p, f]) => [p, f.content]));
      const limit = Math.min(25, Number(query.get("limit")) || 12);
      let keyword: ReturnType<typeof searchFiles> = [];
      try {
        keyword = searchFiles(contents, words, { limit: 25 });
      } catch {
        keyword = []; // a query without real words
      }
      // As you type: keyword hits at once; "meaning=1" (after a pause) adds search by meaning.
      const semantic = query.get("meaning") === "1" ? await semanticFor(env, options) : null;
      const { mode, hits } = semantic
        ? await hybridSearch(semantic, contents, words, keyword, { allow: () => true, limit })
        : { mode: "keyword" as const, hits: keyword.slice(0, limit).map((h) => ({ ...h, byMeaning: false })) };
      return json({ mode, hits: hits.map((h) => ({ ...h, title: titleOf(files[h.path]!.content) || null })) });
    }

    case "GET /api/semantic":
    case "POST /api/semantic/fill": {
      // Settings shows the index's state, and fills it a step at a time while it is open.
      const settings = await loadSettings(env.OAUTH_KV, env.PROTECTED_PATHS);
      const semantic = await semanticFor(env, options);
      const snapshot = await store.snapshot();
      let error: string | null = null;
      if (route === "POST /api/semantic/fill" && semantic) {
        try {
          await refreshIndex(semantic, snapshot, STEP_FILL);
        } catch (failure) {
          console.warn("Could not fill the search index", failure);
          error = "failed";
        }
      }
      const status = await semanticStatus(env.OAUTH_KV as unknown as SemanticKV, snapshot, {
        enabled: settings.semanticSearch,
        available: Boolean(options.semantic),
      });
      return json({ ...status, error });
    }

    case "GET /api/proposals": {
      const { files } = await store.snapshot();
      const pFile = await proposalsFile();
      const memLang = await memoryLang();
      const file = files[pFile];
      const pending = file ? await parseProposals(file.content) : [];
      const decided = (await store.history(pFile, 100)).flatMap((commit) => {
        const c = describeCommit(commit);
        const decision = decisionOf(c.subject);
        return decision ? [{ ...c, ...decision, reason: reasonOf(commit.message) }] : [];
      });
      const context = files[CONTEXT_FILE];
      return json({
        proposalsFile: pFile,
        pending: pending.map((proposal) => {
          const target = proposalTarget(proposal.target);
          const content = files[target]?.content ?? "";
          const sections = sectionsOf(content);
          // A change or removal shows the line it touches; an addition, the group it goes in.
          const match = proposal.replaces ? findItem(content, proposal.replaces, proposal.group) : null;
          const named = proposal.group ? sectionByName(sections, proposal.group) : null;
          // When / Why only for a line that lands among the rules; the owner may pick another section.
          const lines = { rules: formatRule(proposal, memLang, true), other: formatRule(proposal, memLang, false) };
          const rules = proposal.kind === "add" ? (named?.rules ?? true) : match ? match.n !== null : true;
          return {
            ...proposal,
            target,
            section: rulesSectionTitle(target, memLang),
            line: rules ? lines.rules : lines.other,
            lines,
            groups: groupsOf(content, proposal.group),
            group: named?.path ?? defaultGroup(content),
            match: match && { path: match.path, n: match.n, text: match.text },
            similar: proposal.kind === "add" ? similarRule(content, proposal.rule) : null,
          };
        }),
        decided,
        globalGroups: context ? groupsOf(context.content).filter((g) => g.rules) : [],
      });
    }

    case "POST /api/proposals/approve": {
      const body = await readJson(request);
      const proposalId = text(body.id);
      const pFile = await proposalsFile();
      const memLang = await memoryLang();
      const file = await store.read(pFile);
      const found = file ? await removeProposal(file.content, proposalId) : null;
      if (!found) throw new HttpError(409, "proposalChanged");
      const target = text(body.target) ? webPath(body.target) : proposalTarget(found.proposal.target);
      if (target === pFile) throw new HttpError(400, "ruleInProposals");
      // The owner may turn an addition into a change ("change rule 4 instead"), or a change into an addition.
      const kind: ProposalKind = body.kind === "add" || body.kind === "change" || body.kind === "remove" ? body.kind : found.proposal.kind;
      const current = await store.read(target);
      const content = current?.content ?? "";
      const group = text(body.group) || found.proposal.group;
      // The line the owner saw in the preview, exactly; else the one the proposal names.
      const wanted = text(body.replaces);
      const item =
        kind === "add"
          ? null
          : wanted
            ? sectionsOf(content).flatMap(linesOf).find((i) => i.text === wanted)
            : findItem(content, found.proposal.replaces ?? "", found.proposal.group);
      if (kind !== "add" && !item) throw new HttpError(409, "ruleGone");
      // When / Why only for a line that lands among the rules.
      const rules = item ? item.n !== null : ((group ? sectionByName(sectionsOf(content), group) : null)?.rules ?? true);
      const wording = text(body.rule) || formatRule(found.proposal, memLang, rules);
      const line = kind === "remove" ? singleLine(wording) : ruleLine(wording);
      if (kind !== "remove" && line.length < 3) throw new HttpError(400, "ruleEmpty");
      const trailer = kind === "remove" ? undefined : await sensitiveTrailer([line], body.allowSensitive);
      let next: string;
      let subject: string;
      if (kind === "add") {
        next = insertLine(content, target, line, group, memLang);
        subject = `${t(memLang, "newRule")}: ${oneLine(line, 80)}`;
      } else {
        if (!item) throw new HttpError(409, "ruleGone");
        next = kind === "change" ? replaceItem(content, item, line) : removeItem(content, item);
        subject = `${t(memLang, kind === "change" ? "ruleChanged" : "ruleRemoved")}: ${oneLine(kind === "change" ? line : item.text, 80)}`;
      }
      await store.put(target, next, { version: current?.version, message: message(subject, trailer), author });
      await removeEntry(pFile, proposalId, () => `${t(memLang, "proposalApproved")}: ${oneLine(kind === "remove" ? found.proposal.rule : line, 80)}`);
      return json({ target, line, kind });
    }

    case "POST /api/proposals/discard": {
      const body = await readJson(request);
      const pFile = await proposalsFile();
      const memLang = await memoryLang();
      const reason = oneLine(text(body.reason), 200);
      if (reason) await sensitiveTrailer([reason], false);
      const proposal = await removeEntry(
        pFile,
        text(body.id),
        (p) => `${t(memLang, "proposalDiscarded")}: ${oneLine(p.rule || "—", 80)}`,
        reason ? `${REASON_TRAILER}${reason}` : undefined,
      );
      return json({ discarded: proposal.id });
    }

    case "GET /api/settings": {
      const settings = await loadSettings(env.OAUTH_KV, env.PROTECTED_PATHS);
      const commits = (await store.history(undefined, 100)).map(describeCommit);
      return json({
        ...settings,
        repo: store.repo,
        branch: store.branch,
        lastChange: commits[0] ?? null,
        access: rt.access,
        tokenExpiresAt: rt.access.kind === "token" ? tokenExpiry(store.tokenExpiration) : null,
        sensitiveExceptions: commits.filter((c) => c.sensitive),
      });
    }
  }
  return json({ error: t(lang, "notFound") }, 404);
}

/** A connection the owner manages: an OAuth grant, or a token for a cloud agent (src/tokens.ts). */
interface OwnedConnection {
  kind: "oauth" | "token";
  id: string;
  /** Where its name, access and usage are kept; "" for a grant from before connection ids. */
  connectionId: string;
  label: string;
  clientName: string;
  /** Whether it was granted writing: by its consent, or by the owner who created the token. */
  granted: boolean;
  createdAt: string;
  revoke: () => Promise<void>;
}

/** Grants first, then tokens: the session owner's only. */
async function connectionsOf(env: WebEnv, session: WebSession): Promise<OwnedConnection[]> {
  const [grants, tokens] = await Promise.all([listGrants(env, session.githubId), listTokens(env.OAUTH_KV)]);
  return [
    ...grants.map((grant): OwnedConnection => {
      const meta = (grant.metadata ?? {}) as Record<string, unknown>;
      return {
        kind: "oauth",
        id: grant.id,
        connectionId: text(meta.connectionId),
        label: text(meta.label),
        clientName: text(meta.clientName),
        granted: grant.scope.includes(SCOPE_WRITE),
        createdAt: new Date(grant.createdAt * 1000).toISOString(),
        revoke: () => env.OAUTH_PROVIDER.revokeGrant(grant.id, session.githubId),
      };
    }),
    ...tokens
      .filter((token) => token.githubId === session.githubId)
      .map(
        (token): OwnedConnection => ({
          kind: "token",
          id: token.connectionId,
          connectionId: token.connectionId,
          label: token.label,
          clientName: "Token",
          granted: true,
          createdAt: token.createdAt,
          revoke: async () => {
            await revokeToken(env.OAUTH_KV, token.connectionId);
          },
        }),
      ),
  ];
}

async function connectionOf(env: WebEnv, session: WebSession, id: string): Promise<OwnedConnection | null> {
  return (await connectionsOf(env, session)).find((connection) => connection.id === id) ?? null;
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
