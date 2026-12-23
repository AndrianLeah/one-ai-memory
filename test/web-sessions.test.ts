/** The web interface's sign-in, sessions and same-origin rule, and the language of a memory nobody set up. */

import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { handleWeb, isWebRoute } from "../src/web/index.ts";
import { renewSession } from "../src/session.ts";
import { fakeEmbedder, githubSignIn, searchEngine } from "./helpers.ts";
import { BASE, cookie, env, github, kv, openMemory, readFile, useMemory, useSemantic, web } from "./web-memory.ts";

beforeEach(openMemory);

describe("web sessions", () => {
  it("requires a session, and checks the account against the current configuration", async () => {
    const anonymous = await handleWeb(new Request(`${BASE}/api/session`), env, { fetch: github.fetch });
    assert.equal(anonymous.status, 401);
    const me = await web("GET", "/api/session");
    assert.equal(me.status, 200);
    assert.equal(me.data.login, "me");
    assert.equal(me.data.mcpUrl, `${BASE}/mcp`);
    assert.equal(me.data.memoryLang, "it");
    env.ALLOWED_GITHUB_USER_ID = "7";
    assert.equal((await web("GET", "/api/session")).status, 401);
  });

  it("refuses writes that do not come from the app itself", async () => {
    const body = { path: "nuova.md", content: "# Nuova\n" };
    assert.equal((await web("PUT", "/api/file", body, { "Sec-Fetch-Site": "cross-site" })).status, 403);
    const noFetchMetadata = await handleWeb(
      new Request(`${BASE}/api/file`, {
        method: "PUT",
        headers: { Cookie: cookie, "Content-Type": "application/json", Origin: "https://evil.example" },
        body: JSON.stringify(body),
      }),
      env,
      { fetch: github.fetch },
    );
    assert.equal(noFetchMetadata.status, 403);
    assert.equal(github.files.has("nuova.md"), false);
  });

  it("logs out by forgetting the session", async () => {
    const out = await web("POST", "/api/logout");
    assert.equal(out.status, 200);
    assert.match(out.headers.get("Set-Cookie") ?? "", /Max-Age=0/);
    assert.equal((await web("GET", "/api/session")).status, 401);
  });

  it("stays signed in while it is used, and renews the cookie at most once a day", async () => {
    assert.equal((await web("GET", "/api/session")).headers.get("Set-Cookie"), null, "a new session needs no renewal");
    const [key, stored] = [...kv.data].find(([name]) => name.startsWith("web-session:"))!;
    kv.data.set(key, JSON.stringify({ ...JSON.parse(stored), created: new Date(Date.now() - 25 * 3_600_000).toISOString() }));
    const renewed = await web("GET", "/api/session");
    assert.ok(renewed.headers.get("Set-Cookie")?.startsWith(`${cookie}; Path=/; Max-Age=2592000;`), String(renewed.headers.get("Set-Cookie")));
    assert.equal(kv.ttls.get(key), 2_592_000);
    assert.equal((await web("GET", "/api/session")).headers.get("Set-Cookie"), null);

    // KV out of writes: the session goes on, and is renewed another day.
    kv.data.set(key, JSON.stringify({ ...JSON.parse(stored), created: new Date(Date.now() - 25 * 3_600_000).toISOString() }));
    kv.failing.add("put web-session");
    assert.equal((await web("GET", "/api/session")).status, 200);
  });

  it("stays signed out when a request that was still running ends after the sign-out", async () => {
    const [key, stored] = [...kv.data].find(([name]) => name.startsWith("web-session:"))!;
    kv.data.set(key, JSON.stringify({ ...JSON.parse(stored), created: new Date(Date.now() - 48 * 3_600_000).toISOString() }));
    const puts = kv.puts;
    const [slow] = await Promise.all([web("GET", "/api/memory"), web("GET", "/api/today"), web("POST", "/api/logout")]);
    assert.equal(slow.headers.get("Set-Cookie"), null);
    assert.equal(kv.data.has(key), false);
    assert.equal((await web("GET", "/api/session")).status, 401);

    // Also when the request that renews has read the session already.
    kv.data.set(key, JSON.stringify({ ...JSON.parse(stored), created: new Date(Date.now() - 48 * 3_600_000).toISOString() }));
    const open = { id: cookie.split("=")[1]!, session: JSON.parse(kv.data.get(key)!) };
    kv.data.delete(key);
    assert.equal(await renewSession(env, open), null);
    assert.equal(kv.data.has(key), false);
    assert.ok(kv.puts >= puts);
  });

  it("signs out in this browser even when the storage refuses to forget the session", async () => {
    kv.failing.add("delete ");
    const out = await web("POST", "/api/logout");
    assert.equal(out.status, 200);
    assert.match(out.headers.get("Set-Cookie") ?? "", /Max-Age=0/);
  });

  it("shows a page, not data, when the sign-in itself can't be saved", async () => {
    const login = await handleWeb(new Request(`${BASE}/login`), env, { fetch: github.fetch });
    const state = new URL(login.headers.get("Location")!).searchParams.get("state")!;
    kv.failing.add("put web-session");
    const headers = { Cookie: login.headers.get("Set-Cookie")!.split(";")[0]! };
    const failed = await handleWeb(new Request(`${BASE}/callback?state=${state}&code=abc`, { headers }), env, { fetch: githubSignIn(42, []) });
    assert.equal(failed.status, 503);
    assert.match(failed.headers.get("Content-Type") ?? "", /^text\/html/);
    assert.match(await failed.text(), /Cloudflare KV/);
  });

  it("signs in only the owner's GitHub account, and forgets GitHub's token at once", async () => {
    const signIn = async (id: number) => {
      const login = await handleWeb(new Request(`${BASE}/login`), env, { fetch: github.fetch });
      const state = new URL(login.headers.get("Location")!).searchParams.get("state")!;
      const loginCookie = login.headers.get("Set-Cookie")!.split(";")[0]!;
      const calls: string[] = [];
      const answer = await handleWeb(new Request(`${BASE}/callback?state=${state}&code=abc`, { headers: { Cookie: loginCookie } }), env, { fetch: githubSignIn(id, calls) });
      return { location: answer.headers.get("Location"), session: answer.headers.getSetCookie().find((c) => c.startsWith("__Host-oam-session=")), calls };
    };
    const owner = await signIn(42);
    assert.equal(owner.location, "/");
    const opened = await handleWeb(new Request(`${BASE}/api/session`, { headers: { Cookie: owner.session!.split(";")[0]! } }), env, { fetch: github.fetch });
    assert.equal(opened.status, 200);
    assert.deepEqual(owner.calls, ["POST /login/oauth/access_token", "GET /user", "DELETE /applications/client/token"]);

    const stranger = await signIn(99);
    assert.deepEqual([stranger.location, stranger.session], ["/?signin=denied", undefined]);
    assert.equal(stranger.calls.at(-1), "DELETE /applications/client/token");
  });

  it("says that the storage doesn't answer, instead of signing the owner out or asking to set up again", async () => {
    kv.failing.add("get web-session");
    const failed = await web("GET", "/api/memory");
    assert.deepEqual([failed.status, failed.data.code], [503, "storageFailed"]);
  });

  it("answers as it should when only the search index can't be looked after", async () => {
    useSemantic({ engine: searchEngine(), embed: fakeEmbedder().embed });
    try {
      kv.failing.add("get settings");
      const saved = await web("PUT", "/api/file", { path: "nuova.md", content: "# Nuova\n" });
      assert.equal(saved.status, 200, JSON.stringify(saved.data));
      assert.equal(github.text("nuova.md"), "# Nuova\n");
      assert.equal((await web("GET", "/api/file?path=manca.md")).status, 404);
    } finally {
      useSemantic(undefined);
    }
  });

  it("finds nothing, without an error, for a search with no word in it yet", async () => {
    for (const q of ["a b", "C #1", "a", ""]) {
      const { status, data } = await web("GET", `/api/search?q=${encodeURIComponent(q)}`);
      assert.deepEqual([status, data], [200, { mode: "keyword", hits: [] }], q);
    }
    github.externalEdit("progetti/casa.md", "# 새 집\n\n이사 계획.\n");
    for (const q of ["집", "새 집"]) assert.deepEqual((await web("GET", `/api/search?q=${encodeURIComponent(q)}`)).data.hits.map((hit: { path: string }) => hit.path), ["progetti/casa.md"], q);
  });

  it("starts the GitHub sign-in tied to this browser, and rejects a foreign answer", async () => {
    const puts = kv.puts;
    const login = await handleWeb(new Request(`${BASE}/login`), env);
    assert.equal(login.status, 302);
    const location = new URL(login.headers.get("Location")!);
    assert.equal(location.origin, "https://github.com");
    // The same callback as the assistants' sign-in: a GitHub OAuth app may accept only that exact URL.
    assert.equal(location.searchParams.get("redirect_uri"), `${BASE}/callback`);
    assert.equal(location.searchParams.get("code_challenge_method"), "S256");
    // The state and the PKCE verifier stay in this browser: nothing is written to KV by whoever opens /login.
    assert.equal(kv.puts, puts);
    assert.match(login.headers.get("Set-Cookie") ?? "", /^__Host-oam-login=w\.[\w-]+\.[\w-]+; Path=\/; .*HttpOnly; Secure; SameSite=Lax/);

    const state = location.searchParams.get("state")!;
    const loginCookie = login.headers.get("Set-Cookie")!.split(";")[0]!;
    // Back on /callback: the web sign-in's state starts with "w.", even once the login cookie has expired...
    assert.equal(isWebRoute(new Request(`${BASE}/callback?state=${state}&code=abc`, { headers: { Cookie: loginCookie } })), true);
    assert.equal(isWebRoute(new Request(`${BASE}/callback?state=${state}&code=abc`)), true);
    // ...while the assistants' states (made by the OAuth library) never contain a dot.
    assert.equal(isWebRoute(new Request(`${BASE}/callback?state=AbC-123_x&code=abc`, { headers: { Cookie: loginCookie } })), false);

    // Without this browser's cookie the answer is refused, and the page says the sign-in expired.
    const foreign = await handleWeb(new Request(`${BASE}/callback?state=${state}&code=abc`), env);
    assert.equal(foreign.status, 302);
    assert.equal(foreign.headers.get("Location"), "/?signin=expired");
    const cancelled = await handleWeb(new Request(`${BASE}/callback?state=${state}&error=access_denied`, { headers: { Cookie: loginCookie } }), env);
    assert.equal(cancelled.headers.get("Location"), "/?signin=cancelled");
  });
});

describe("the memory's language without a wizard installation", () => {
  const ENGLISH_PROPOSALS = `# Rule proposals

Format of each proposal: …

### 2026-12-02 · ChatGPT

- Rule: Use pnpm, not npm
- Where: \`projects/string-tuner.md\`
- When: installing and building
- Why: the lockfile is pnpm

### 2026-12-03 · Claude work

Answer concisely: the answer first, then the details.
`;
  const subject = (index = 0) => github.commits[index]!.message.split("\n")[0];

  beforeEach(() => {
    useMemory({
      "context.md": "# About me\n\n## Global rules\n\n- Answer in English.\n",
      "projects/string-tuner.md": "# String Tuner\n\nA guitar tuner.\n",
      "proposals.md": ENGLISH_PROPOSALS,
    });
  });

  it("writes an English memory's commit subjects and rules in English, from one snapshot per request", async () => {
    assert.equal((await web("GET", "/api/session")).data.memoryLang, "en");

    let heads = github.count("GET /commits/main");
    const { data } = await web("GET", "/api/proposals");
    assert.equal(github.count("GET /commits/main"), heads + 1);
    assert.equal(data.proposalsFile, "proposals.md");
    const [pnpm, concise] = data.pending;
    const line = "Use pnpm, not npm. When: installing and building. Why: the lockfile is pnpm.";
    assert.deepEqual([pnpm.target, pnpm.section, pnpm.line], ["projects/string-tuner.md", "Project rules", line]);
    assert.deepEqual([concise.target, concise.section], ["context.md", "Global rules"]);

    heads = github.count("GET /commits/main");
    const approved = await web("POST", "/api/proposals/approve", { id: pnpm.id });
    assert.equal(approved.status, 200, JSON.stringify(approved.data));
    assert.equal(github.count("GET /commits/main"), heads + 1);
    assert.equal(github.text("projects/string-tuner.md"), `# String Tuner\n\nA guitar tuner.\n\n## Project rules\n\n- ${line}\n`);
    assert.equal(github.commits[0]!.message, `Proposal approved: ${line}\n\nvia: me · web\nNew rule: ${line}`);

    assert.equal((await web("POST", "/api/proposals/discard", { id: concise.id })).status, 200);
    assert.equal(subject(), "Proposal discarded: Answer concisely: the answer first, then the details.");
    const decided = (await web("GET", "/api/proposals")).data.decided as Array<{ decision: string }>;
    assert.deepEqual(decided.map((d) => d.decision), ["discarded", "approved"]);

    assert.equal((await web("PUT", "/api/file", { path: "projects/plant-care.md", content: "# Plant Care\n" })).status, 200);
    assert.equal(subject(), "Create projects/plant-care.md");
    let { version } = await readFile("projects/plant-care.md");
    assert.equal((await web("PUT", "/api/file", { path: "projects/plant-care.md", content: "# Plant Care\n\nPaused.\n", version })).status, 200);
    assert.equal(subject(), "Update projects/plant-care.md");
    ({ version } = await readFile("projects/plant-care.md"));
    assert.equal((await web("DELETE", `/api/file?path=projects/plant-care.md&version=${version}`)).status, 200);
    assert.equal(subject(), "Delete projects/plant-care.md");
  });

  it("falls back to English when the file names do not tell the language", async () => {
    useMemory({ "context.md": "# Chi sono\n\n- Rispondi in italiano.\n", "appunti.md": "# Appunti\n" });
    assert.equal((await web("GET", "/api/session")).data.memoryLang, "en");
    assert.equal((await web("GET", "/api/memory")).data.proposalsFile, "proposals.md");
    assert.equal((await web("PUT", "/api/file", { path: "idee.md", content: "# Idee\n" })).status, 200);
    assert.equal(subject(), "Create idee.md");
  });

  it("still opens the session when GitHub refuses the token", async () => {
    env.GITHUB_TOKEN = "revoked";
    const me = await web("GET", "/api/session");
    assert.equal(me.status, 200);
    assert.deepEqual([me.data.login, me.data.memoryLang], ["me", "en"]);
  });
});
