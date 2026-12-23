/**
 * The setup wizard end to end, against an in-memory GitHub that also plays
 * the GitHub App side (manifest conversion, installations, tokens) and checks
 * the app's JWT signatures with a real RSA key.
 */

import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { forgetTokens, installationToken, type Lang, loadRuntime, readInstallation, writeInstallation } from "../src/config.ts";
import { MAX_FILE_BYTES } from "../src/guard.ts";
import { appJwt, appManifest, appName, installationRepos, pemToPkcs8 } from "../src/githubapp.ts";
import { handleMcp } from "../src/mcp.ts";
import { decisionOf, formatRule } from "../src/proposals.ts";
import { insertRule } from "../src/sections.ts";
import { forgetAppChecks, handleSetup } from "../src/setup/index.ts";
import { buildContext, starterFiles } from "../src/templates.ts";
import { layoutOf, memoryLangOf } from "../src/vocabulary.ts";
import type { WebEnv } from "../src/env.ts";
import { createSession } from "../src/session.ts";
import { handleWeb } from "../src/web/index.ts";
import { appKeyPair, callTool, type FakeApp, FakeGitHub, FakeKV, mcpClient, rulesOf } from "./helpers.ts";

const BASE = "https://memory.test";
const { pem: PEM, publicKey } = await appKeyPair();

let github: FakeGitHub;
let kv: FakeKV;
let env: WebEnv;
let app: FakeApp;

function newEnv(extra: Partial<WebEnv> = {}): WebEnv {
  return {
    OAUTH_KV: kv,
    OWNER_GITHUB_LOGIN: "Me",
    OAUTH_PROVIDER: { listUserGrants: async () => ({ items: [] }), revokeGrant: async () => undefined },
    ...extra,
  };
}

beforeEach(() => {
  forgetTokens();
  forgetAppChecks();
  github = new FakeGitHub(); // an empty repository, as just created on github.com
  kv = new FakeKV();
  app = {
    pem: PEM,
    publicKey,
    clientId: "Iv23liTestClient",
    owner: { id: 42, login: "me", type: "User" },
    installations: new Map([[7, { accountId: 42, accountLogin: "me", repos: [{ full_name: github.repo, private: true, default_branch: "main" }] }]]),
    tokensIssued: 0,
  };
  github.app = app;
  env = newEnv();
});

async function call(method: string, path: string, options: { body?: unknown; cookie?: string; site?: string } = {}) {
  const headers: Record<string, string> = { "Sec-Fetch-Site": options.site ?? "same-origin" };
  if (options.cookie) headers.Cookie = options.cookie;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  const response = await handleSetup(
    new Request(`${BASE}${path}`, { method, headers, body: options.body === undefined ? undefined : JSON.stringify(options.body) }),
    env,
    { fetch: github.fetch },
  );
  const data = response.headers.get("Content-Type")?.includes("json") ? ((await response.json()) as Record<string, any>) : {};
  return { status: response.status, data, headers: response.headers };
}

const cookieOf = (headers: Headers, name: string) =>
  headers
    .getSetCookie()
    .map((c) => c.split(";")[0]!)
    .find((c) => c.startsWith(`${name}=`))!;

/** Steps 1 and the sign-in: the app exists and the owner has a session. */
async function createApp(lang: Lang = "it"): Promise<string> {
  const start = await call("POST", "/api/setup/github", { body: { lang } });
  assert.equal(start.status, 200, JSON.stringify(start.data));
  const state = new URL(start.data.action).searchParams.get("state")!;
  const back = await call("GET", `/setup/github/callback?code=conv123&state=${state}`, { cookie: cookieOf(start.headers, "__Host-oam-setup") });
  assert.equal(back.status, 302);
  return (await createSession(env, { id: "42", login: "me" })).split(";")[0]!;
}

/** GitHub sends the browser back after installing the app; the wizard, signed in, checks it. */
async function install(session: string, id = 7) {
  const back = await call("GET", `/setup/installed?installation_id=${id}&setup_action=install`);
  assert.equal(back.headers.get("Location"), `/?installation_id=${id}&setup_action=install`);
  return call("POST", "/api/setup/recheck", { cookie: session, body: { installationId: id } });
}

describe("setup wizard", () => {
  it("starts with the GitHub App, built from a manifest bound to this address", async () => {
    const before = await call("GET", "/api/setup");
    assert.deepEqual([before.data.mode, before.data.step, before.data.ownerLogin, before.data.ownerMissing], ["wizard", "github", "Me", false]);

    const start = await call("POST", "/api/setup/github", { body: { lang: "it" } });
    assert.match(start.data.action, /^https:\/\/github\.com\/settings\/apps\/new\?state=[\w-]+$/);
    const manifest = JSON.parse(start.data.manifest);
    assert.equal(manifest.name, "one-ai-memory-me");
    assert.equal(manifest.redirect_url, `${BASE}/setup/github/callback`);
    assert.deepEqual(manifest.callback_urls, [`${BASE}/callback`]);
    assert.equal(manifest.setup_url, `${BASE}/setup/installed`);
    assert.deepEqual(manifest.default_permissions, { contents: "write", metadata: "read" });
    assert.equal(manifest.public, false);
    assert.match(start.headers.get("Set-Cookie") ?? "", /__Host-oam-setup=[\w-]+; Path=\/; .*HttpOnly; Secure; SameSite=Lax/);
    // Step 1 keeps its data under the attempt's own state: the installation itself is untouched.
    assert.equal(await readInstallation(kv), null);
  });

  it("keeps the app when GitHub sends the owner back, then signs them in with it", async () => {
    const start = await call("POST", "/api/setup/github", { body: { lang: "it" } });
    const state = new URL(start.data.action).searchParams.get("state")!;
    const back = await call("GET", `/setup/github/callback?code=conv123&state=${state}`, { cookie: cookieOf(start.headers, "__Host-oam-setup") });
    const location = new URL(back.headers.get("Location")!);
    assert.equal(location.origin + location.pathname, "https://github.com/login/oauth/authorize");
    assert.equal(location.searchParams.get("client_id"), app.clientId);
    assert.equal(location.searchParams.get("redirect_uri"), `${BASE}/callback`);
    const installation = await readInstallation(kv);
    assert.deepEqual([installation?.owner, installation?.app?.slug, installation?.origin], [{ id: "42", login: "me" }, "one-ai-memory-me", BASE]);
    assert.equal((await call("GET", "/api/setup")).data.step, "signin");
  });

  it("refuses an app created by another account, and a callback without this browser's cookie", async () => {
    const start = await call("POST", "/api/setup/github", { body: { lang: "it" } });
    const state = new URL(start.data.action).searchParams.get("state")!;
    const foreign = await call("GET", `/setup/github/callback?code=conv123&state=${state}`);
    assert.equal(foreign.headers.get("Location"), "/?setup=expired");

    app.owner = { id: 99, login: "intruder", type: "User" };
    const again = await call("POST", "/api/setup/github", { body: { lang: "it" } });
    const state2 = new URL(again.data.action).searchParams.get("state")!;
    const wrong = await call("GET", `/setup/github/callback?code=conv123&state=${state2}`, { cookie: cookieOf(again.headers, "__Host-oam-setup") });
    // Nothing is kept: the address alone tells the wizard which app to delete.
    assert.equal(wrong.headers.get("Location"), "/?setup=wrong_account&app=one-ai-memory-intruder&account=intruder&type=User");
    assert.equal(await readInstallation(kv), null);
    const status = await call("GET", "/api/setup");
    assert.deepEqual([status.data.step, status.data.error], ["github", null]);
  });

  it("only accepts GitHub's answer at the address step 1 named", async () => {
    env = newEnv({ PUBLIC_URL: "https://elsewhere.test" });
    const start = await call("POST", "/api/setup/github", { body: { lang: "it" } });
    assert.equal(JSON.parse(start.data.manifest).redirect_url, "https://elsewhere.test/setup/github/callback");
    const state = new URL(start.data.action).searchParams.get("state")!;
    const back = await call("GET", `/setup/github/callback?code=conv123&state=${state}`, { cookie: cookieOf(start.headers, "__Host-oam-setup") });
    assert.equal(back.headers.get("Location"), "/?setup=expired");
    assert.equal(await readInstallation(kv), null);
  });

  it("sends the owner back to the wizard when GitHub's answer can't be used", async () => {
    const start = await call("POST", "/api/setup/github", { body: { lang: "it" } });
    const state = new URL(start.data.action).searchParams.get("state")!;
    const bad = await call("GET", `/setup/github/callback?code=not%20valid&state=${state}`, { cookie: cookieOf(start.headers, "__Host-oam-setup") });
    assert.deepEqual([bad.status, bad.headers.get("Location")], [302, "/?setup=failed"]);
  });

  it("needs to know the owner, and only accepts writes from this app", async () => {
    env = newEnv({ OWNER_GITHUB_LOGIN: "" });
    assert.equal((await call("GET", "/api/setup")).data.ownerMissing, true);
    const refused = await call("POST", "/api/setup/github", { body: {} });
    assert.deepEqual([refused.status, refused.data.code], [409, "owner_missing"]);
    env = newEnv();
    assert.equal((await call("POST", "/api/setup/github", { body: {}, site: "cross-site" })).status, 403);
  });

  it("installs on the private repository, writes the starter notes, then walks to the end", async () => {
    const session = await createApp();
    const repoStep = await call("GET", "/api/setup", { cookie: session });
    assert.equal(repoStep.data.step, "repo");
    assert.equal(repoStep.data.installUrl, "https://github.com/apps/one-ai-memory-me/installations/new");
    assert.match(repoStep.data.newRepoUrl, /visibility=private/);

    const installed = await install(session);
    assert.equal(installed.data.step, "profile");
    assert.deepEqual([...github.files.keys()].sort(), ["context.md", "lezioni.md", "progetti/_modello.md", "proposte.md"]);
    assert.match(github.commits[0]!.message, /^Prepara la memoria\n\nvia: me · setup$/);
    assert.equal((await call("GET", "/api/setup", { cookie: session })).data.step, "profile");

    const profile = await call("POST", "/api/setup/profile", {
      cookie: session,
      body: { name: "Andrian", work: "Sviluppo app", answerLanguage: "italiano", rules: ["Rispondi in italiano.", "Usa TypeScript."] },
    });
    assert.equal(profile.status, 200, JSON.stringify(profile.data));
    const context = github.text("context.md")!;
    assert.match(context, /- Nome: Andrian\n- Lavoro: Sviluppo app\n- Lingua delle risposte: italiano/);
    assert.deepEqual(rulesOf(context), ["Rispondi in italiano.", "Usa TypeScript."]);
    assert.equal((await call("GET", "/api/setup", { cookie: session })).data.step, "connect");

    assert.equal((await call("POST", "/api/setup/finish", { cookie: session })).status, 200);
    assert.equal((await call("GET", "/api/setup", { cookie: session })).data.step, "done");

    // The memory now works for the interface and for assistants, through the app's installation token.
    const rt = await loadRuntime(env, BASE, { fetch: github.fetch });
    assert.deepEqual([rt.ready, rt.repo, rt.allowedUserId, rt.access.kind], [true, github.repo, "42", "app"]);
    const memory = await handleWeb(new Request(`${BASE}/api/memory`, { headers: { Cookie: session } }), env, { fetch: github.fetch });
    assert.equal(memory.status, 200);
    assert.equal(((await memory.json()) as { proposalsFile: string }).proposalsFile, "proposte.md");
    // The wizard stored the memory's language: the session tells it without reading the memory.
    const heads = github.count("GET /commits/main");
    const me = await handleWeb(new Request(`${BASE}/api/session`, { headers: { Cookie: session } }), env, { fetch: github.fetch });
    assert.equal(((await me.json()) as { memoryLang: string }).memoryLang, "it");
    assert.equal(github.count("GET /commits/main"), heads);
    const auth = { props: { githubId: "42", login: "me", label: "Claude", clientName: "Claude" }, scope: ["memory:read"] };
    const client = await mcpClient((request) => handleMcp(request, env, auth, { fetch: github.fetch }));
    assert.match((await callTool(client, "memory_context")).text, /- Nome: Andrian/);
    await client.close();
  });

  it("refuses a public repository, and checks again once it is private", async () => {
    const session = await createApp();
    app.installations.get(7)!.repos = [{ full_name: github.repo, private: false, default_branch: "main" }];
    await install(session);
    const refused = await call("GET", "/api/setup", { cookie: session });
    assert.deepEqual([refused.data.step, refused.data.error, refused.data.publicRepos], ["repo", "repo_public", [github.repo]]);
    assert.equal(github.files.size, 0);

    app.installations.get(7)!.repos[0]!.private = true;
    const again = await call("POST", "/api/setup/recheck", { cookie: session });
    assert.deepEqual([again.data.step, again.data.error], ["profile", null]);
  });

  it("refuses an installation that belongs to another account", async () => {
    const session = await createApp();
    app.installations = new Map([[8, { accountId: 99, accountLogin: "intruder", repos: [{ full_name: github.repo, private: true, default_branch: "main" }] }]]);
    const puts = kv.puts;
    const calls = github.calls.length;
    // A stranger opening GitHub's redirect only gets sent to the wizard: nothing is read or written.
    const back = await call("GET", "/setup/installed?installation_id=8");
    assert.equal(back.headers.get("Location"), "/?installation_id=8&setup_action=install");
    assert.deepEqual([kv.puts, github.calls.length], [puts, calls]);
    const status = await call("POST", "/api/setup/recheck", { cookie: session, body: { installationId: 8 } });
    assert.deepEqual([status.data.step, status.data.error], ["repo", "wrong_install"]);
    assert.equal((await call("POST", "/api/setup/recheck", { body: { installationId: 8 } })).status, 401);
  });

  it("finds the owner's installation when GitHub's redirect was missed", async () => {
    const session = await createApp();
    const found = await call("POST", "/api/setup/recheck", { cookie: session });
    assert.deepEqual([found.data.step, found.data.error], ["profile", null]);
    assert.equal(found.data.installationUrl, "https://github.com/settings/installations/7");
    assert.equal((await readInstallation(kv))?.installationId, 7);
  });

  it("refuses an installation on all repositories, and scopes every token to the memory", async () => {
    const session = await createApp();
    app.installations.get(7)!.selection = "all";
    const refused = await install(session);
    assert.deepEqual([refused.data.step, refused.data.error], ["repo", "all_repos"]);
    assert.equal(github.files.size, 0);

    app.installations.get(7)!.selection = "selected";
    const again = await call("POST", "/api/setup/recheck", { cookie: session });
    assert.deepEqual([again.data.step, again.data.error], ["profile", null]);
    // Listing the repositories needs no access to their content; looking for a copy of the project
    // only reads; everything else is limited to the memory.
    assert.deepEqual(app.scopes, [
      { repositories: null, permissions: { metadata: "read" } },
      { repositories: ["memory"], permissions: { contents: "read", metadata: "read" } },
      { repositories: ["memory"], permissions: { contents: "write", metadata: "read" } },
    ]);
  });

  it("finds a renamed memory again by its number, and keeps up with its name and default branch", async () => {
    const session = await createApp();
    app.installations.get(7)!.repos = [{ id: 501, full_name: "me/memory", private: true, default_branch: "main" }];
    await install(session);
    const known = (await readInstallation(kv))!;
    assert.deepEqual([known.repo, known.repoId, known.branch], ["me/memory", 501, "main"]);

    app.installations.get(7)!.repos = [{ id: 501, full_name: "me/notes", private: true, default_branch: "trunk" }];
    app.formerNames = { "me/memory": 501 };
    const { repoId: _, ...older } = known; // set up before the number was kept: GitHub still knows the old name
    for (const installation of [known, older]) {
      await writeInstallation(kv, installation);
      const status = await call("POST", "/api/setup/recheck", { cookie: session });
      assert.deepEqual([status.data.step, status.data.repo, status.data.error], ["profile", "me/notes", null]);
      const now = (await readInstallation(kv))!;
      assert.deepEqual([now.repo, now.repoId, now.branch], ["me/notes", 501, "trunk"]);
    }
  });

  it("writes the introduction once: a page left open on that step never replaces what was written since", async () => {
    const session = await createApp("en");
    await install(session);
    const profile = { name: "Andrian", rules: ["Answer in English"] };
    assert.equal((await call("POST", "/api/setup/profile", { cookie: session, body: profile })).status, 200);
    // The same answers sent twice: nothing to write, nothing wrong.
    const commits = github.commits.length;
    assert.equal((await call("POST", "/api/setup/profile", { cookie: session, body: profile })).status, 200);
    assert.equal(github.commits.length, commits);

    github.externalEdit("context.md", "# About me\n\nRules written since.\n");
    await call("POST", "/api/setup/finish", { cookie: session });
    const late = await call("POST", "/api/setup/profile", { cookie: session, body: { name: "Someone" } });
    assert.deepEqual([late.status, late.data.code], [409, "profileWritten"]);
    assert.equal(github.text("context.md"), "# About me\n\nRules written since.\n");
    assert.equal((await call("POST", "/api/setup/profile", { cookie: session, body: { skip: true } })).status, 200, "skipping still works");
  });

  it("writes the missing starter notes in one commit, after the one that creates the branch", async () => {
    await install(await createApp("en"));
    assert.equal(github.commits.length, 2);
    assert.ok(github.commits.every((c) => c.message.startsWith("Start the memory") || /via: me · setup/.test(c.message)));
  });

  it("lets the owner choose among several private repositories", async () => {
    const session = await createApp();
    app.installations.get(7)!.repos = [
      { full_name: "me/other", private: true, default_branch: "main" },
      { full_name: github.repo, private: true, default_branch: "main" },
    ];
    app.pageSize = 1; // one repository per page: the list follows GitHub's "next" links
    await install(session);
    const status = await call("GET", "/api/setup", { cookie: session });
    assert.deepEqual(status.data.repoCandidates, ["me/other", github.repo]);
    assert.equal((await call("POST", "/api/setup/repo", { body: { repo: github.repo } })).status, 401);
    const chosen = await call("POST", "/api/setup/repo", { cookie: session, body: { repo: github.repo } });
    assert.deepEqual([chosen.data.step, chosen.data.repo], ["profile", github.repo]);
  });

  it("keeps an existing memory: adds only the missing starter files and skips the introduction", async () => {
    github = new FakeGitHub({ "context.md": "# Chi sono\n\nAndrian.\n", "progetti/tuner.md": "# Tuner\n" });
    github.app = app;
    const session = await createApp();
    await install(session);
    assert.equal(github.text("context.md"), "# Chi sono\n\nAndrian.\n");
    assert.ok(github.files.has("proposte.md") && github.files.has("lezioni.md"));
    assert.equal((await call("GET", "/api/setup", { cookie: session })).data.step, "connect");
  });

  it("leaves alone, and counts, the notes of an existing memory that are too large to be read here", async () => {
    const large = `# Chi sono\n\n${"x".repeat(MAX_FILE_BYTES)}\n`;
    github = new FakeGitHub({ "context.md": large, "lezioni.md": large });
    github.app = app;
    const session = await createApp("en");
    await install(session);
    assert.deepEqual([github.text("context.md"), github.text("lezioni.md")], [large, large]);
    assert.ok(github.files.has("proposte.md"), "their names tell the memory's language");
    assert.equal((await call("GET", "/api/setup", { cookie: session })).data.step, "connect");
  });

  it("keeps the language of an existing memory, whatever language the setup used", async () => {
    github = new FakeGitHub({ "context.md": "# About me\n\nAndrian.\n", "projects/tuner.md": "# Tuner\n" });
    github.app = app;
    const session = await createApp("it");
    await install(session);
    assert.ok(github.files.has("proposals.md") && github.files.has("lessons.md"));
    assert.ok(!github.files.has("proposte.md") && !github.files.has("lezioni.md"));
    assert.equal((await readInstallation(kv))?.lang, "en");
  });

  it("writes a new memory in the language chosen at the start, its file names and headings too", async () => {
    const session = await createApp("ja");
    await install(session);
    for (const path of ["context.md", "提案.md", "教訓.md", "プロジェクト/_テンプレート.md"]) assert.ok(github.files.has(path), path);
    assert.match(github.text("context.md")!, /^## グローバルルール$/m);
    assert.equal((await readInstallation(kv))?.lang, "ja");
    const status = await call("GET", "/api/setup", { cookie: session });
    assert.equal(status.data.lang, "ja");
  });

  it("keeps a Spanish memory Spanish, whatever language the setup used", async () => {
    github = new FakeGitHub({ "context.md": "# Sobre mí\n\nAndrian.\n", "proyectos/afinador.md": "# Afinador\n", "diario/2026-12.md": "# Diario\n" });
    github.app = app;
    const session = await createApp("it");
    await install(session);
    assert.ok(github.files.has("propuestas.md") && github.files.has("lecciones.md"));
    assert.ok(!github.files.has("proposte.md"));
    assert.equal((await readInstallation(kv))?.lang, "es");
  });

  it("still asks for the introduction when the context is the untouched starter one", async () => {
    github = new FakeGitHub(starterFiles("it"));
    github.app = app;
    const session = await createApp();
    await install(session);
    assert.equal((await call("GET", "/api/setup", { cookie: session })).data.step, "profile");
  });

  it("writes an English memory when set up in English", async () => {
    const session = await createApp("en");
    await install(session);
    assert.deepEqual([...github.files.keys()].sort(), ["context.md", "lessons.md", "projects/_template.md", "proposals.md"]);
    assert.match(github.text("context.md")!, /^# About me/);
    assert.match(github.commits[0]!.message, /^Set up the memory/);
  });

  it("says nothing about the installation to strangers", async () => {
    const session = await createApp();
    await install(session);
    const anonymous = await call("GET", "/api/setup");
    assert.deepEqual([anonymous.data.repo, anonymous.data.installUrl, anonymous.data.app, anonymous.data.installationUrl], [null, null, null, null]);
    await call("POST", "/api/setup/profile", { cookie: session, body: { skip: true } });
    await call("POST", "/api/setup/finish", { cookie: session });
    // Once it is done, not even the owner's GitHub login.
    const after = await call("GET", "/api/setup");
    assert.deepEqual([after.data.step, after.data.ownerLogin, after.data.error], ["done", null, null]);
  });

  it("starts over when the app is deleted on GitHub, with the same account only", async () => {
    const session = await createApp();
    await install(session);
    await call("POST", "/api/setup/profile", { cookie: session, body: { name: "Andrian" } });
    await call("POST", "/api/setup/finish", { cookie: session });
    assert.deepEqual((await call("POST", "/api/setup/github", { body: { lang: "it" } })).data.code, "app_exists");

    app.clientId = "Iv23liAnotherApp"; // the old app is gone: GitHub refuses its JWTs from now on
    forgetAppChecks();
    const gone = await call("GET", "/api/setup");
    assert.deepEqual([gone.data.step, gone.data.error, gone.data.ownerLogin], ["github", "app_gone", "me"]);

    // Someone else can't take the server over by creating their app now.
    app.owner = { id: 99, login: "me", type: "User" };
    const intruder = await call("POST", "/api/setup/github", { body: { lang: "it" } });
    const state = new URL(intruder.data.action).searchParams.get("state")!;
    const refused = await call("GET", `/setup/github/callback?code=c&state=${state}`, { cookie: cookieOf(intruder.headers, "__Host-oam-setup") });
    assert.match(refused.headers.get("Location")!, /^\/\?setup=wrong_account/);

    // The owner creates a new app: the installation starts again from step 2, with the same memory.
    app.owner = { id: 42, login: "me", type: "User" };
    const again = await call("POST", "/api/setup/github", { body: { lang: "it" } });
    const state2 = new URL(again.data.action).searchParams.get("state")!;
    const back = await call("GET", `/setup/github/callback?code=c&state=${state2}`, { cookie: cookieOf(again.headers, "__Host-oam-setup") });
    assert.match(back.headers.get("Location")!, /^https:\/\/github\.com\/login\/oauth\/authorize/);
    const fresh = await readInstallation(kv);
    assert.deepEqual([fresh?.repo, fresh?.completedAt, fresh?.owner?.id], [undefined, undefined, "42"]);
    const resumed = await install(session);
    assert.deepEqual([resumed.data.step, resumed.data.error], ["connect", null]);
  });

  it("never takes a storage failure for a new installation", async () => {
    await install(await createApp());
    kv.failing.add("get install:v1");
    const status = await call("GET", "/api/setup");
    assert.deepEqual([status.status, status.data.code, status.data.step], [503, "storageFailed", undefined]);
  });

  it("accepts the same owner's new app after they renamed their account", async () => {
    await createApp();
    app.clientId = "Iv23liAnotherApp"; // the old app is gone
    forgetAppChecks();
    app.owner.login = "me-renamed"; // OWNER_GITHUB_LOGIN and the installation still say "me"
    const start = await call("POST", "/api/setup/github", { body: { lang: "it" } });
    const state = new URL(start.data.action).searchParams.get("state")!;
    const back = await call("GET", `/setup/github/callback?code=conv123&state=${state}`, { cookie: cookieOf(start.headers, "__Host-oam-setup") });
    assert.equal(new URL(back.headers.get("Location")!).origin, "https://github.com", String(back.headers.get("Location")));
    assert.equal((await readInstallation(kv))?.owner?.login, "me-renamed");
  });

  it("keeps the web interface's sign-out and session working when GitHub refuses the app", async () => {
    const session = await createApp();
    await install(session);
    await call("POST", "/api/setup/profile", { cookie: session, body: { skip: true } });
    await call("POST", "/api/setup/finish", { cookie: session });
    app.refuseTokens = true;
    forgetTokens();
    for (const key of [...kv.data.keys()]) if (key.startsWith("github-app-token:")) kv.data.delete(key);
    const web = (method: string, path: string) =>
      handleWeb(new Request(`${BASE}${path}`, { method, headers: { Cookie: session, "Sec-Fetch-Site": "same-origin", "X-OAM-Lang": "en" } }), env, { fetch: github.fetch });
    const memory = await web("GET", "/api/memory");
    assert.equal(memory.status, 503);
    assert.match(((await memory.json()) as { error: string }).error, /GitHub no longer gives access/);
    assert.equal((await web("GET", "/api/session")).status, 200);
    assert.equal((await web("POST", "/api/logout")).status, 200);
  });

  it("is skipped entirely in manual mode", async () => {
    env = newEnv({ GITHUB_TOKEN: "t", MEMORY_REPO: "me/memory", ALLOWED_GITHUB_USER_ID: "42" });
    assert.deepEqual((await call("GET", "/api/setup")).data, { mode: "manual", step: "done" });
  });
});

describe("GitHub App pieces", () => {
  it("signs app JWTs GitHub can verify, from the PKCS#1 key GitHub hands out", async () => {
    const jwt = await appJwt({ clientId: "Iv23liX", pem: PEM });
    const [header, payload, signature] = jwt.split(".");
    const decode = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    assert.ok(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", publicKey, decode(signature!), new TextEncoder().encode(`${header}.${payload}`)));
    const claims = JSON.parse(new TextDecoder().decode(decode(payload!)));
    assert.equal(claims.iss, "Iv23liX");
    assert.ok(claims.exp - claims.iat <= 600);
    assert.equal(pemToPkcs8(PEM)[0], 0x30);
  });

  it("reuses an installation token until it is about to expire", async () => {
    const credentials = { id: 1, slug: "s", name: "s", htmlUrl: "", clientId: app.clientId, clientSecret: "x", pem: PEM };
    await installationToken(kv, credentials, 7, github.fetch);
    forgetTokens(); // a new isolate: the KV copy is used
    await installationToken(kv, credentials, 7, github.fetch);
    assert.equal(app.tokensIssued, 1);
  });

  it("names the app within GitHub's 34 characters, with its own name for a local test", () => {
    assert.equal(appName("a-very-long-github-username-indeed"), "one-ai-memory-a-very-long-github-u");
    assert.ok(appName("a-very-long-github-username-indeed", true).length <= 34);
    assert.equal(JSON.parse(JSON.stringify(appManifest("http://localhost:8787", "Me", "d"))).name, "one-ai-memory-local-me");
    assert.equal(appManifest(BASE, "me", "d").hook_attributes && (appManifest(BASE, "me", "d").hook_attributes as { active: boolean }).active, false);
  });
});

describe("installation record", () => {
  it("bridges KV's delay for its own writes, then trusts KV again (a reset by hand included)", async () => {
    await writeInstallation(kv, { origin: BASE, lang: "it", createdAt: "2026-12-03T00:00:00Z" });
    kv.data.delete("install:v1");
    assert.equal((await readInstallation(kv))?.origin, BASE);
    assert.equal(await readInstallation(kv, Date.now() + 61_000), null);
  });

  it("lists every page of the app's repositories", async () => {
    app.active = 7;
    app.pageSize = 1;
    app.installations.get(7)!.repos.push({ full_name: "me/second", private: true, default_branch: "main" });
    assert.deepEqual((await installationRepos(github.token, github.fetch)).map((r) => r.fullName), [github.repo, "me/second"]);
  });
});

describe("two languages", () => {
  it("formats, places and recognises rules in English too", () => {
    assert.equal(formatRule({ rule: "Use pnpm", when: "installing", why: "the lockfile is pnpm" }, "en"), "Use pnpm. When: installing. Why: the lockfile is pnpm.");
    assert.equal(insertRule("# P\n", "projects/p.md", "Use Expo.", "en"), "# P\n\n## Project rules\n\n- Use Expo.\n");
    assert.deepEqual(rulesOf(buildContext("en")), ["Answer in English. Why: it is my working language.", "Do not store sensitive data in the memory.", "Before proposing code, read the project's rules."]);
    assert.deepEqual(decisionOf("Proposal approved: Use pnpm."), { decision: "approved", rule: "Use pnpm." });
    assert.deepEqual(decisionOf("Proposta scartata: Usa npm."), { decision: "discarded", rule: "Usa npm." });
    assert.equal(decisionOf("Aggiorna lo stato"), null);
  });

  it("finds the proposals file of either language", () => {
    assert.equal(layoutOf(undefined, ["context.md", "proposte.md"]).proposals, "proposte.md");
    assert.equal(layoutOf(undefined, ["context.md"]).proposals, "proposals.md");
    // The names tie between two languages: English, with the proposals file that is there.
    const tied = layoutOf(undefined, ["context.md", "projects/app.md", "proposte.md"]);
    assert.deepEqual([tied.lang, tied.projects, tied.proposals], ["en", "projects/", "proposte.md"]);
    assert.equal(Object.keys(starterFiles("it")).length, 4);
    assert.deepEqual([memoryLangOf(["context.md", "progetti/a.md"]), memoryLangOf(["lessons.md"]), memoryLangOf(["context.md"])], ["it", "en", null]);
  });
});
