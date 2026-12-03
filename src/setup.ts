/**
 * The setup wizard's server side: from a freshly deployed Worker to a working
 * memory, with nothing typed into configuration files.
 *
 *   GET  /api/setup              where the setup stands (no session needed)
 *   POST /api/setup/github       step 1: the manifest form that creates the GitHub App
 *   GET  /setup/github/callback  GitHub created the app: keep it, then sign the owner in
 *   GET  /setup/installed        GitHub installed the app: back to the wizard, which checks it
 *   POST /api/setup/recheck      look at the app's installation and repositories again
 *   POST /api/setup/repo         choose the repository, when the app sees several
 *   POST /api/setup/profile      step 3: write context.md from "introduce yourself"
 *   POST /api/setup/finish       done: the interface opens
 *
 * Who may set it up: only the GitHub account named in OWNER_GITHUB_LOGIN (asked
 * by the Deploy button). The app it creates must belong to that account; after
 * that, only the owner's session changes anything. Nothing a visitor sends can
 * change the stored installation: step 1 keeps its data under the attempt's own
 * random state, and GitHub's redirects only send the browser back to the wizard.
 * The app sees only the repositories the owner picks ("All repositories" is
 * refused), the memory must be private, and tokens are scoped to it.
 *
 * One-click updates: the owner may also give the app their copy of the project
 * (the repository the Deploy button made), from GitHub's installation settings.
 * GitHub then sends the browser back here, and the recheck recognises the copy
 * (package.json named "one-ai-memory" and a wrangler.jsonc): it is kept as the
 * installation's code repository, never offered as the memory, and may be public.
 * A repository that couldn't be checked is never offered as the memory either, and
 * once the setup is done the memory is never swapped for another repository.
 *
 * Starting over: if the owner deletes the app on GitHub, the wizard notices and
 * offers step 1 again; the new app must belong to the same account.
 */

import { filled, type Installation, installationToken, type Lang, loadRuntime, readInstallation, type Runtime, writeInstallation } from "./config.ts";
import {
  appManifest,
  type AppCredentials,
  convertManifest,
  appStatus as fetchAppStatus,
  findInstallation,
  getInstallation,
  GithubAccessError,
  type GithubFetch,
  type InstallationInfo,
  type InstalledRepo,
  installationRepos,
} from "./githubapp.ts";
import { HttpError, pickLang, t } from "./i18n.ts";
import { randomToken } from "./signin.ts";
import { GitHubStore } from "./store.ts";
import { buildContext, LAYOUTS, memoryLangOf, starterFiles } from "./templates.ts";
import { detectCopy, pickCopy } from "./update.ts";
import { assertSameOrigin, cookie, errorResponse, json, readCookie, readJson, readSession, startLogin, text, type WebEnv } from "./web.ts";

export type SetupStep = "github" | "signin" | "repo" | "profile" | "connect" | "done";

export interface SetupOptions {
  /** GitHub fetch: tests and the demo pass an in-memory GitHub. */
  fetch?: GithubFetch;
}

const SETUP_COOKIE = "__Host-oam-setup";
const STATE_TTL = 3600;
const statePrefix = "setup-state:v1:";

/** What step 1 knows about one attempt, kept under its random state until GitHub comes back. */
interface PendingApp {
  origin: string;
  lang: Lang;
  createdAt: string;
}

export const isSetupRoute = (pathname: string): boolean =>
  pathname === "/api/setup" || pathname.startsWith("/api/setup/") || pathname.startsWith("/setup/");

export async function handleSetup(request: Request, env: WebEnv, options: SetupOptions = {}): Promise<Response> {
  const url = new URL(request.url);
  const lang = pickLang(request);
  const fetchImpl: GithubFetch = options.fetch ?? ((input, init) => fetch(input, init));
  try {
    const rt = await loadRuntime(env, request.url, { fetch: fetchImpl });
    const route = `${request.method} ${url.pathname}`;
    if (rt.mode === "manual") {
      return route === "GET /api/setup" ? json({ mode: "manual", step: "done" }) : json({ error: t(lang, "notFound") }, 404);
    }
    if (request.method !== "GET") assertSameOrigin(request, rt);
    switch (route) {
      case "GET /api/setup":
        return json(await status(request, env, rt, fetchImpl));
      case "POST /api/setup/github":
        return await startApp(request, env, rt, fetchImpl);
      case "GET /setup/github/callback":
        return await appCreated(request, env, rt, lang, fetchImpl);
      case "GET /setup/installed":
        return installed(url);
      case "POST /api/setup/recheck": {
        const inst = await ownerOnly(request, env, rt);
        if (!inst.app || !inst.owner) throw new HttpError(409, "notReady");
        const body = await optionalJson(request);
        const wanted = Number(body.installationId);
        await applyInstallation(inst, Number.isSafeInteger(wanted) && wanted > 0 ? wanted : null, env, fetchImpl, url.hostname);
        return json(await status(request, env, await loadRuntime(env, request.url, { fetch: fetchImpl }), fetchImpl));
      }
      case "POST /api/setup/repo": {
        const inst = await ownerOnly(request, env, rt);
        const body = await readJson(request);
        const wanted = text(body.repo);
        if (!inst.repoCandidates?.includes(wanted) || !inst.app || !inst.installationId) throw new HttpError(400, "badRequest");
        const listing = await installationToken(env.OAUTH_KV, inst.app, inst.installationId, fetchImpl);
        const repo = (await installationRepos(listing, fetchImpl)).find((r) => r.fullName === wanted && r.private);
        if (!repo) throw new HttpError(409, "badRequest");
        await chooseRepo(inst, repo, env, fetchImpl);
        await writeInstallation(env.OAUTH_KV, inst);
        return json(await status(request, env, await loadRuntime(env, request.url, { fetch: fetchImpl }), fetchImpl));
      }
      case "POST /api/setup/profile": {
        const inst = await ownerOnly(request, env, rt);
        if (!inst.seeded || !inst.repo || !inst.app || !inst.installationId || !inst.owner) throw new HttpError(409, "notReady");
        const body = await readJson(request);
        if (body.skip !== true) await writeProfile(inst, body, env, fetchImpl);
        inst.profileDone = true;
        await writeInstallation(env.OAUTH_KV, inst);
        return json({ ok: true });
      }
      case "POST /api/setup/finish": {
        const inst = await ownerOnly(request, env, rt);
        if (!inst.seeded || !inst.profileDone) throw new HttpError(409, "notReady");
        inst.completedAt = new Date().toISOString();
        await writeInstallation(env.OAUTH_KV, inst);
        return json({ ok: true });
      }
    }
    return json({ error: t(lang, "notFound") }, 404);
  } catch (error) {
    // GitHub stopped accepting the app: ask again on the next status, which then offers to start over.
    if (error instanceof GithubAccessError && error.status === 401) appChecks.clear();
    return errorResponse(error, lang);
  }
}

/** A JSON body when there is one: the wizard's "check again" sends none. */
async function optionalJson(request: Request): Promise<Record<string, unknown>> {
  if (!(request.headers.get("Content-Type") ?? "").startsWith("application/json")) return {};
  return readJson(request);
}

// ---- is the app still there? -----------------------------------------------------------

const appChecks = new Map<number, { status: "alive" | "gone"; at: number }>();
const APP_CHECK_MS = 5 * 60_000;

/** Whether GitHub still knows the app: asked at most every five minutes per app, unless `fresh`. */
async function appStatus(app: AppCredentials, fetchImpl: GithubFetch, fresh = false): Promise<"alive" | "gone"> {
  const known = appChecks.get(app.id);
  if (!fresh && known && Date.now() - known.at < APP_CHECK_MS) return known.status;
  const result = await fetchAppStatus(app, fetchImpl);
  appChecks.set(app.id, { status: result, at: Date.now() });
  return result;
}

/** Forgets what is known about apps (tests). */
export function forgetAppChecks(): void {
  appChecks.clear();
}

// ---- status ------------------------------------------------------------------------

export interface SetupStatus {
  mode: "wizard";
  step: SetupStep;
  signedIn: boolean;
  ownerLogin: string | null;
  ownerMissing: boolean;
  lang: Lang | null;
  mcpUrl: string;
  newRepoUrl: string;
  installUrl: string | null;
  installationUrl: string | null;
  app: { name: string; htmlUrl: string } | null;
  repo: string | null;
  repoCandidates: string[];
  publicRepos: string[];
  /** The owner's copy of the project, linked for one-click updates (owner only). */
  codeRepo: string | null;
  error: string | null;
}

async function status(request: Request, env: WebEnv, rt: Runtime, fetchImpl: GithubFetch): Promise<SetupStatus> {
  const inst = rt.installation;
  const signedIn = !!(await readSession(request, env, rt.allowedUserId));
  const gone = !!inst?.app && (await appStatus(inst.app, fetchImpl)) === "gone";
  let step: SetupStep;
  if (!inst?.app || !inst.owner || gone) step = "github";
  else if (!signedIn) step = inst.completedAt ? "done" : "signin";
  else if (!inst.repo || !inst.seeded) step = "repo";
  else if (!inst.profileDone) step = "profile";
  else if (!inst.completedAt) step = "connect";
  else step = "done";
  const lang = inst?.lang ?? pickLang(request);
  const repoName = lang === "en" ? "ai-memory" : "memoria-ai";
  const description = lang === "en" ? "Shared memory of my AI assistants" : "Memoria condivisa dei miei assistenti AI";
  // Only the owner sees what the installation is made of; visitors see what the first steps need.
  const owner = signedIn && !gone;
  return {
    mode: "wizard",
    step,
    signedIn,
    ownerLogin: signedIn || !inst?.completedAt || gone ? rt.ownerLogin : null,
    ownerMissing: !rt.ownerLogin,
    lang: inst?.lang ?? null,
    mcpUrl: `${rt.baseUrl}/mcp`,
    newRepoUrl: `https://github.com/new?${new URLSearchParams({ name: repoName, visibility: "private", description, owner: "@me" })}`,
    installUrl: owner && inst?.app ? `https://github.com/apps/${encodeURIComponent(inst.app.slug)}/installations/new` : null,
    installationUrl: owner && inst?.installationId ? `https://github.com/settings/installations/${inst.installationId}` : null,
    app: owner && inst?.app ? { name: inst.app.name, htmlUrl: inst.app.htmlUrl } : null,
    repo: owner ? (inst?.repo ?? null) : null,
    repoCandidates: owner ? (inst?.repoCandidates ?? []) : [],
    publicRepos: owner ? (inst?.publicRepos ?? []) : [],
    codeRepo: owner ? (inst?.codeRepo ?? null) : null,
    error: gone ? "app_gone" : signedIn ? (inst?.error ?? null) : null,
  };
}

async function ownerOnly(request: Request, env: WebEnv, rt: Runtime): Promise<Installation> {
  const session = await readSession(request, env, rt.allowedUserId);
  if (!session || !rt.installation) throw new HttpError(401, "signIn", { signedOut: true });
  return { ...rt.installation };
}

// ---- step 1: the GitHub App ----------------------------------------------------------

async function startApp(request: Request, env: WebEnv, rt: Runtime, fetchImpl: GithubFetch): Promise<Response> {
  const existing = rt.installation;
  if (existing?.app && (await appStatus(existing.app, fetchImpl)) !== "gone") throw new HttpError(409, "badRequest", { code: "app_exists" });
  if (!rt.ownerLogin) throw new HttpError(409, "badRequest", { code: "owner_missing" });
  const body = await optionalJson(request);
  const lang: Lang = body.lang === "en" ? "en" : body.lang === "it" ? "it" : pickLang(request);
  // The address GitHub will send the owner back to: this one, unless PUBLIC_URL pins another.
  const origin = filled(env.PUBLIC_URL) ? env.PUBLIC_URL.trim().replace(/\/+$/, "") : new URL(request.url).origin;
  const state = randomToken();
  const pending: PendingApp = { origin, lang, createdAt: new Date().toISOString() };
  await env.OAUTH_KV.put(`${statePrefix}${state}`, JSON.stringify(pending), { expirationTtl: STATE_TTL });
  const description =
    lang === "en"
      ? "One AI Memory: the shared memory of your AI assistants. It reads and writes only the memory repository."
      : "One AI Memory: la memoria condivisa dei tuoi assistenti AI. Legge e scrive solo il repository della memoria.";
  const headers = new Headers();
  headers.append("Set-Cookie", cookie(SETUP_COOKIE, state, STATE_TTL, "Lax"));
  return json(
    {
      action: `https://github.com/settings/apps/new?state=${encodeURIComponent(state)}`,
      manifest: JSON.stringify(appManifest(origin, rt.ownerLogin, description)),
    },
    200,
    headers,
  );
}

const sameLogin = (a: string, b: string) => a.replace(/^@/, "").toLowerCase() === b.replace(/^@/, "").toLowerCase();

/** KV writes can fail now and then: the app's key exists only in this answer, so try a few times. */
async function persist(env: WebEnv, installation: Installation): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await writeInstallation(env.OAUTH_KV, installation);
      return;
    } catch (error) {
      if (attempt >= 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 200 * attempt));
    }
  }
}

async function appCreated(request: Request, env: WebEnv, rt: Runtime, lang: Lang, fetchImpl: GithubFetch): Promise<Response> {
  const redirect = (query = "") => {
    const headers = new Headers({ Location: `/${query}`, "Cache-Control": "no-store" });
    headers.append("Set-Cookie", cookie(SETUP_COOKIE, "", 0, "Lax"));
    return new Response(null, { status: 302, headers });
  };
  try {
    const params = new URL(request.url).searchParams;
    const state = params.get("state") ?? "";
    const code = params.get("code") ?? "";
    if (!state || !code || state !== readCookie(request, SETUP_COOKIE)) return redirect("?setup=expired");
    const key = `${statePrefix}${state}`;
    const pending = (await env.OAUTH_KV.get(key, "json")) as PendingApp | null;
    // GitHub sends the owner back to the address the manifest named: it must be this one.
    if (!pending?.origin || new URL(pending.origin).origin !== new URL(request.url).origin) return redirect("?setup=expired");

    const existing = await readInstallation(env.OAUTH_KV);
    if (existing?.app && (await appStatus(existing.app, fetchImpl, true)) !== "gone") {
      await env.OAUTH_KV.delete(key);
      return redirect();
    }
    const { app, owner } = await convertManifest(code, fetchImpl);
    await env.OAUTH_KV.delete(key);
    const sameOwner = existing?.owner ? existing.owner.id === String(owner.id) : true;
    if (owner.type !== "User" || !rt.ownerLogin || !sameLogin(owner.login, rt.ownerLogin) || !sameOwner) {
      console.warn(`Setup: app created by ${owner.login} (${owner.type}), expected ${rt.ownerLogin}`);
      // Nothing is kept: the wizard shows which app to delete, from the address alone.
      return redirect(`?${new URLSearchParams({ setup: "wrong_account", app: app.slug, account: owner.login, type: owner.type })}`);
    }
    const next: Installation = { origin: pending.origin, lang: pending.lang, createdAt: pending.createdAt, app, owner: { id: owner.id, login: owner.login } };
    await persist(env, next);
    appChecks.set(app.id, { status: "alive", at: Date.now() });
    // Straight on to "sign in with GitHub" with the new app, so the next steps know it is the owner.
    const signIn = await startLogin(env, rt, lang, {
      oauth: { clientId: app.clientId, clientSecret: app.clientSecret },
      allowedUserId: owner.id,
      baseUrl: pending.origin,
    });
    signIn.headers.append("Set-Cookie", cookie(SETUP_COOKIE, "", 0, "Lax"));
    return signIn;
  } catch (error) {
    console.error("Setup: creating the GitHub App failed", error);
    return redirect("?setup=failed");
  }
}

// ---- step 2: the memory repository ---------------------------------------------------

/**
 * GitHub's redirect after the app is installed. Anyone can open it, so it only
 * sends the browser back to the wizard: there, the owner's session checks it.
 */
function installed(url: URL): Response {
  const id = url.searchParams.get("installation_id") ?? "";
  const action = url.searchParams.get("setup_action") === "update" ? "update" : "install";
  const query = /^\d{1,15}$/.test(id) ? `?${new URLSearchParams({ installation_id: id, setup_action: action })}` : "";
  return new Response(null, { status: 302, headers: { Location: `/${query}`, "Cache-Control": "no-store" } });
}

/** The owner's installation of the app: the one named (when it is theirs), the known one, or found on GitHub. */
async function ownerInstallation(inst: Installation, wanted: number | null, fetchImpl: GithubFetch): Promise<InstallationInfo | "wrong" | null> {
  const app = inst.app!;
  const ownerId = inst.owner!.id;
  let refused = false;
  for (const id of [wanted, inst.installationId]) {
    if (!id) continue;
    // An id from a redirect can be forged: GitHub says whose installation it is.
    const info = await getInstallation(app, id, fetchImpl);
    if (info?.accountId === ownerId) return info;
    if (id === wanted) refused = true;
  }
  const found = await findInstallation(app, ownerId, fetchImpl);
  return found ?? (refused ? "wrong" : null);
}

/**
 * Checks the owner's installation, recognises the owner's copy of the project among
 * the repositories it covers, then picks the memory among the others.
 */
async function applyInstallation(inst: Installation, wanted: number | null, env: WebEnv, fetchImpl: GithubFetch, hostname: string): Promise<void> {
  const app = inst.app!;
  const info = await ownerInstallation(inst, wanted, fetchImpl);
  inst.publicRepos = [];
  if (!info || info === "wrong") {
    inst.error = info === "wrong" ? "wrong_install" : "no_repo";
    await writeInstallation(env.OAUTH_KV, inst);
    return;
  }
  inst.installationId = info.id;
  inst.error = null;
  if (info.repositorySelection === "all") {
    // The app could write every repository of the account: the owner narrows it to the memory first.
    inst.error = "all_repos";
    await writeInstallation(env.OAUTH_KV, inst);
    return;
  }
  // Kept now: if a later step fails, "check again" starts from here.
  await writeInstallation(env.OAUTH_KV, inst);

  const listing = await installationToken(env.OAUTH_KV, app, info.id, fetchImpl);
  const given = await installationRepos(listing, fetchImpl);
  const { copies, undetermined, skipped } = await findCopies(inst, given, env, fetchImpl);
  // Never the memory, even if it looked like a copy: an update would write the project's code into it.
  const code = pickCopy(
    copies.filter((c) => c.repo.fullName.toLowerCase() !== inst.repo?.toLowerCase()),
    hostname,
  );
  inst.codeRepo = code?.repo.fullName;
  inst.codeBranch = code?.repo.defaultBranch;
  inst.codeWorker = code?.workerName || undefined;
  // A copy of the project is never the memory, and may be public: it is not counted below. Nor is a
  // repository that couldn't be checked: it may be a copy, so it can't become the memory.
  const unknown = [...undetermined, ...skipped];
  const repos = given.filter((r) => !copies.some((c) => c.repo.fullName === r.fullName) && !unknown.includes(r));
  const privateRepos = repos.filter((r) => r.private);
  const current = privateRepos.find((r) => r.fullName === inst.repo);
  // Set up and in use: the memory is never swapped for another repository behind the owner's back.
  const settled = !!inst.completedAt && !!inst.repo && !!inst.seeded;
  if (current && inst.seeded) {
    inst.repoCandidates = [];
    // No copy found, and some repositories couldn't be looked at: the owner may be waiting for one.
    if (!code && unknown.length) inst.error = undetermined.length ? "copy_check_failed" : "too_many_repos";
  } else if (settled) {
    // The app no longer sees the memory (or it became public): say so, and keep it as it is.
    inst.error = "memory_missing";
    inst.repoCandidates = [];
  } else if (unknown.length) {
    // Fail closed: no memory is chosen (or seeded) while a repository may be a copy of the project.
    inst.error = undetermined.length ? "copy_check_failed" : "too_many_repos";
    inst.repoCandidates = [];
  } else if (repos.length === 0) {
    inst.error = "no_repo";
  } else if (privateRepos.length === 0) {
    inst.error = "repo_public";
    inst.publicRepos = repos.map((r) => r.fullName);
  } else if (privateRepos.length === 1) {
    await chooseRepo(inst, privateRepos[0]!, env, fetchImpl);
  } else {
    inst.repo = undefined;
    inst.seeded = false;
    inst.repoCandidates = privateRepos.map((r) => r.fullName);
  }
  if (!inst.error && privateRepos.length < repos.length) inst.publicRepos = repos.filter((r) => !r.private).map((r) => r.fullName);
  await writeInstallation(env.OAUTH_KV, inst);
}

/** At most this many repositories are opened to recognise a copy of the project (each costs two or three requests). */
const MAX_COPY_CHECKS = 8;

interface CopyCheck {
  copies: Array<{ repo: InstalledRepo; workerName: string }>;
  /** GitHub didn't answer for these: they may be copies. */
  undetermined: InstalledRepo[];
  /** Past MAX_COPY_CHECKS: not opened, so they may be copies too. */
  skipped: InstalledRepo[];
}

/**
 * The copies of the project among the repositories the owner gave the app (the memory,
 * once set up, is not opened). The linked copy is looked at first, then the private
 * repositories (those that could become the memory), then the public ones. Tokens
 * used here can only read.
 */
async function findCopies(inst: Installation, repos: InstalledRepo[], env: WebEnv, fetchImpl: GithubFetch): Promise<CopyCheck> {
  const memory = inst.seeded ? inst.repo : undefined;
  const rank = (r: InstalledRepo) => (r.fullName === inst.codeRepo ? 0 : r.private ? 1 : 2);
  const toCheck = repos.filter((r) => r.fullName !== memory).sort((a, b) => rank(a) - rank(b));
  const result: CopyCheck = { copies: [], undetermined: [], skipped: toCheck.slice(MAX_COPY_CHECKS) };
  for (const repo of toCheck.slice(0, MAX_COPY_CHECKS)) {
    try {
      const token = await installationToken(env.OAUTH_KV, inst.app!, inst.installationId!, fetchImpl, repo.fullName, "read");
      const copy = await detectCopy(repo, token, fetchImpl);
      if (copy) result.copies.push({ repo, workerName: copy.workerName });
    } catch (error) {
      if (error instanceof GithubAccessError && error.status === 401) throw error; // the app itself is gone
      // GitHub didn't answer for this one: the copy already linked stays linked; any other is looked at next time.
      console.warn(`Setup: could not tell whether ${repo.fullName} is a copy of the project`, error);
      if (repo.fullName === inst.codeRepo) result.copies.push({ repo, workerName: inst.codeWorker ?? "" });
      else result.undetermined.push(repo);
    }
  }
  // Back in GitHub's order: among several copies, "the first" is the first GitHub lists.
  result.copies.sort((a, b) => repos.indexOf(a.repo) - repos.indexOf(b.repo));
  return result;
}

/**
 * Uses a repository as the memory: the starter notes go in, and nothing that is
 * there is overwritten. An existing memory keeps its language and its rules.
 */
async function chooseRepo(inst: Installation, repo: InstalledRepo, env: WebEnv, fetchImpl: GithubFetch): Promise<void> {
  const app = inst.app as AppCredentials;
  const owner = inst.owner!;
  const token = await installationToken(env.OAUTH_KV, app, inst.installationId!, fetchImpl, repo.fullName);
  // Never a copy of the project, whatever the checks before said: its code is not a memory.
  if (await detectCopy(repo, token, fetchImpl)) throw new HttpError(409, "badRequest", { code: "copy_not_memory" });
  inst.repo = repo.fullName;
  inst.branch = repo.defaultBranch;
  inst.repoCandidates = [];
  const store = new GitHubStore({ repo: repo.fullName, branch: repo.defaultBranch, token, cache: env.OAUTH_KV, fetch: fetchImpl });
  const author = { name: owner.login, email: `${owner.id}+${owner.login}@users.noreply.github.com` };

  if (await store.isEmpty()) {
    const message = `${t(inst.lang, "setupSeed")}\n\nvia: ${owner.login} · setup`;
    // The first file creates the branch, so it goes without one; then one commit per file, in order.
    let first = true;
    for (const [path, content] of Object.entries(starterFiles(inst.lang))) {
      await putFile(token, repo.fullName, first ? null : repo.defaultBranch, path, content, message, author, fetchImpl);
      first = false;
    }
    inst.profileDone = false;
  } else {
    const { files: existing } = await store.snapshot();
    inst.lang = memoryLangOf(Object.keys(existing)) ?? inst.lang;
    const message = `${t(inst.lang, "setupSeed")}\n\nvia: ${owner.login} · setup`;
    for (const [path, content] of Object.entries(starterFiles(inst.lang))) {
      if (existing[path]) continue;
      await store.put(path, content, { message, author });
    }
    // An existing memory already says who the owner is, unless its context is still the untouched starter one.
    const context = existing[LAYOUTS[inst.lang].context]?.content;
    inst.profileDone = !!context && context.trim() !== buildContext(inst.lang).trim();
  }
  inst.seeded = true;
}

async function putFile(
  token: string,
  repo: string,
  branch: string | null,
  path: string,
  content: string,
  message: string,
  author: { name: string; email: string },
  fetchImpl: GithubFetch,
): Promise<void> {
  const bytes = new TextEncoder().encode(content);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const body: Record<string, unknown> = { message, content: btoa(binary), author };
  if (branch) body.branch = branch;
  const response = await fetchImpl(`https://api.github.com/repos/${repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "one-ai-memory",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`GitHub refused to create ${path} (${response.status}).`);
}

// ---- step 3: introduce yourself ------------------------------------------------------

async function writeProfile(inst: Installation, body: Record<string, unknown>, env: WebEnv, fetchImpl: GithubFetch): Promise<void> {
  const rules = Array.isArray(body.rules) ? body.rules.filter((r): r is string => typeof r === "string") : undefined;
  const content = buildContext(inst.lang, {
    name: text(body.name),
    work: text(body.work),
    answerLanguage: text(body.answerLanguage),
    rules,
  });
  const token = await installationToken(env.OAUTH_KV, inst.app!, inst.installationId!, fetchImpl, inst.repo);
  const store = new GitHubStore({ repo: inst.repo!, branch: inst.branch ?? "main", token, cache: env.OAUTH_KV, fetch: fetchImpl });
  const path = LAYOUTS[inst.lang].context;
  const current = await store.read(path);
  if (current?.content === content) return;
  const owner = inst.owner!;
  await store.put(path, content, {
    version: current?.version,
    message: `${t(inst.lang, "setupProfile")}\n\nvia: ${owner.login} · setup`,
    author: { name: owner.login, email: `${owner.id}+${owner.login}@users.noreply.github.com` },
  });
}
