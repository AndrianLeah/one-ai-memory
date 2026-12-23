/**
 * Who may enter: the Worker's own entry (src/index.ts) with the real OAuth
 * library, from an app's registration to its first call, against a GitHub that
 * only signs people in. Node has no `cloudflare:workers` and doesn't import
 * .wasm files: the two are stood in for below.
 */

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { Env } from "../src/env.ts";
import { sha256, toBase64Url } from "../src/bytes.ts";
import { FakeGitHub, FakeKV, githubSignIn } from "./helpers.ts";

registerHooks({
  resolve: (specifier, context, next) =>
    specifier === "cloudflare:workers"
      ? { url: "data:text/javascript,export class WorkerEntrypoint { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }", shortCircuit: true }
      : next(specifier, context),
  load: (url, context, next) => (url.endsWith(".wasm") ? { format: "module", source: "export default null;", shortCircuit: true } : next(url, context)),
});
const { default: worker } = await import("../src/index.ts");

const BASE = "https://memory.test";
const APP = "https://app.example/callback";

/** Cloudflare's KV as the OAuth library also uses it: raw text and lists of keys. */
class LibraryKV extends FakeKV {
  override async get(key: string, options?: unknown): Promise<any> {
    const type = typeof options === "string" ? options : (options as { type?: string } | undefined)?.type;
    if (type === "json" || type === "arrayBuffer") return super.get(key, type as "json");
    return this.data.get(key) ?? null;
  }
  async list({ prefix = "" }: { prefix?: string } = {}) {
    return { keys: [...this.data.keys()].filter((name) => name.startsWith(prefix)).map((name) => ({ name })), list_complete: true };
  }
}

let github: FakeGitHub;
let kv: LibraryKV;
let env: Env;
let pending: Promise<unknown>[];
const realFetch = globalThis.fetch;

beforeEach(() => {
  github = new FakeGitHub({ "context.md": "# Me\n", "projects/app.md": "# App\n" });
  kv = new LibraryKV();
  pending = [];
  env = {
    PUBLIC_URL: BASE,
    MEMORY_REPO: github.repo,
    GITHUB_TOKEN: github.token,
    ALLOWED_GITHUB_USER_ID: "42",
    GITHUB_CLIENT_ID: "client",
    GITHUB_CLIENT_SECRET: "secret",
    OAUTH_KV: kv,
    ASSETS: { fetch: async () => new Response("the web interface") },
  } as unknown as Env;
  globalThis.fetch = github.fetch as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

async function send(path: string, init: RequestInit = {}): Promise<Response> {
  const ctx = { waitUntil: (work: Promise<unknown>) => void pending.push(work), passThroughOnException: () => undefined, props: {} };
  const response = await worker.fetch(new Request(new URL(path, BASE), { redirect: "manual", ...init }) as never, env, ctx as never);
  await Promise.all(pending.splice(0));
  return response as unknown as Response;
}

const cookiesOf = (response: Response): string => response.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
const form = (fields: Record<string, string>) => new URLSearchParams(fields);
const verifier = "v".repeat(43);

/** An app registers itself and opens the consent page, as Claude or ChatGPT do. */
async function openConsent(clientName = "Claude") {
  const registered = await send("/oauth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ client_name: clientName, redirect_uris: [APP], token_endpoint_auth_method: "none" }),
  });
  assert.equal(registered.status, 201, await registered.clone().text());
  const { client_id: clientId } = (await registered.json()) as { client_id: string };
  const query = form({
    response_type: "code",
    client_id: clientId,
    redirect_uri: APP,
    scope: "memory:read memory:write",
    state: "app-state",
    code_challenge: toBase64Url(await sha256(verifier)),
    code_challenge_method: "S256",
  });
  const page = await send(`/authorize?${query}`);
  return { clientId, page, html: await page.clone().text(), cookies: cookiesOf(page) };
}

/** The consent form as the browser sends it back, with the owner's choices. */
async function answer({ html, cookies }: { html: string; cookies: string }, choices: Record<string, string>, headers: Record<string, string> = {}) {
  const hidden = Object.fromEntries([...html.matchAll(/<input[^>]*type="hidden"[^>]*>/g)].map(([tag]) => [/name="([^"]*)"/.exec(tag)![1]!, /value="([^"]*)"/.exec(tag)?.[1] ?? ""]));
  const action = /<form[^>]*action="([^"]*)"/.exec(html)?.[1]?.replace(/&amp;/g, "&") ?? "/authorize";
  return send(action, {
    method: "POST",
    headers: { Origin: BASE, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/x-www-form-urlencoded", Cookie: cookies, ...headers },
    body: form({ ...hidden, ...choices }).toString(),
  });
}

/** GitHub sends the person back, signed in as this account. */
async function signInAs(id: number, toGithub: Response, query = "code=abc") {
  const state = new URL(toGithub.headers.get("Location")!).searchParams.get("state")!;
  const calls: string[] = [];
  globalThis.fetch = githubSignIn(id, calls) as typeof fetch;
  const back = await send(`/callback?state=${encodeURIComponent(state)}&${query}`, { headers: { Cookie: cookiesOf(toGithub) } });
  globalThis.fetch = github.fetch as typeof fetch;
  return { back, calls };
}

/** The app exchanges its code, and calls the memory with what it gets. */
async function connected(clientId: string, back: Response) {
  const code = new URL(back.headers.get("Location")!).searchParams.get("code")!;
  const exchanged = await send("/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form({ grant_type: "authorization_code", code, client_id: clientId, redirect_uri: APP, code_verifier: verifier }).toString(),
  });
  const { access_token: token } = (await exchanged.json()) as { access_token: string };
  const call = (method: string, params: unknown = {}) =>
    send("/mcp", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
  const { result } = (await (await call("tools/list")).json()) as { result: { tools: Array<{ name: string }> } };
  return { call, tools: result.tools.map((tool) => tool.name) };
}

describe("connecting an assistant", () => {
  it("asks the owner, signs them in with GitHub, and lets the app write when they said so", async () => {
    const consent = await openConsent();
    assert.equal(consent.page.status, 200, consent.html);
    assert.match(consent.html, /Claude/);
    const toGithub = await answer(consent, { decision: "approve", write: "on", label: "Claude work" });
    assert.equal(new URL(toGithub.headers.get("Location")!).origin, "https://github.com", await toGithub.text());
    const { back, calls } = await signInAs(42, toGithub);
    const location = new URL(back.headers.get("Location")!);
    assert.deepEqual([location.origin + location.pathname, location.searchParams.get("state")], [APP, "app-state"]);
    assert.deepEqual(calls, ["POST /login/oauth/access_token", "GET /user", "DELETE /applications/client/token"], "GitHub's token is revoked once it said who signed in");

    const { call, tools } = await connected(consent.clientId, back);
    assert.ok(tools.includes("memory_write"));
    await call("tools/call", { name: "memory_write", arguments: { path: "a.md", content: "# A\n", reason: "First note" } });
    assert.match(github.commits[0]!.message, /^First note\n\nvia: Claude work · Claude$/);
  });

  it("gives only the read tools when the owner leaves writing off", async () => {
    const consent = await openConsent();
    const { back } = await signInAs(42, await answer(consent, { decision: "approve" }));
    const { tools } = await connected(consent.clientId, back);
    assert.ok(tools.includes("memory_read"));
    assert.ok(!tools.some((name) => /write|append|edit|delete/.test(name)), tools.join(", "));
  });

  it("refuses everyone else's GitHub account, and gives the app no code", async () => {
    const consent = await openConsent();
    const { back, calls } = await signInAs(99, await answer(consent, { decision: "approve", write: "on" }));
    const location = new URL(back.headers.get("Location")!);
    assert.deepEqual([location.searchParams.get("error"), location.searchParams.get("code")], ["access_denied", null]);
    assert.equal(calls.at(-1), "DELETE /applications/client/token");
  });

  it("tells the app when the owner says no, or cancels on GitHub", async () => {
    const refused = await answer(await openConsent(), { decision: "deny" });
    assert.equal(new URL(refused.headers.get("Location")!).searchParams.get("error"), "access_denied");
    const { back, calls } = await signInAs(42, await answer(await openConsent(), { decision: "approve" }), "error=access_denied");
    assert.equal(new URL(back.headers.get("Location")!).searchParams.get("error"), "access_denied");
    assert.deepEqual(calls, []);
  });

  it("shows an app's name as text, whatever it holds, and takes the answer only from its own page", async () => {
    const consent = await openConsent(`<img src=x onerror="alert(1)">`);
    assert.doesNotMatch(consent.html, /<img src=x/);
    assert.match(consent.html, /&#60;img src=x/);
    const foreign = await answer({ ...consent, cookies: "" }, { decision: "approve", write: "on" }, { Origin: "https://evil.example", "Sec-Fetch-Site": "cross-site" });
    assert.notEqual(new URL(foreign.headers.get("Location") ?? APP).origin, "https://github.com");
    assert.ok(foreign.status >= 400, String(foreign.status));
  });

  it("waits for the setup, and says when GitHub didn't confirm the sign-in", async () => {
    const consent = await openConsent();
    const toGithub = await answer(consent, { decision: "approve" });
    const state = new URL(toGithub.headers.get("Location")!).searchParams.get("state")!;
    globalThis.fetch = (async () => Response.json({ error: "bad_verification_code" })) as typeof fetch;
    const failed = await send(`/callback?state=${encodeURIComponent(state)}&code=old`, { headers: { Cookie: cookiesOf(toGithub), "Accept-Language": "it" } });
    assert.equal(failed.status, 502);
    assert.match(await failed.text(), /GitHub non ha confermato l&#39;accesso \(bad_verification_code\)|GitHub non ha confermato l'accesso \(bad_verification_code\)/);

    env = { OAUTH_KV: kv, OWNER_GITHUB_LOGIN: "me", PUBLIC_URL: BASE } as unknown as Env;
    assert.equal((await send("/authorize?client_id=x")).status, 503);
  });
});

describe("where a request goes", () => {
  it("sends each address to its own part of the server", async () => {
    const unsigned = await send("/mcp", { method: "POST", body: "{}" });
    assert.equal(unsigned.status, 401);
    assert.match(unsigned.headers.get("WWW-Authenticate") ?? "", /Bearer/);
    const token = await send("/mcp", { method: "POST", headers: { Authorization: "Bearer oam_nope" }, body: "{}" });
    assert.deepEqual([token.status, token.headers.get("WWW-Authenticate")], [401, null], "a cloud agent's token never starts OAuth");
    assert.deepEqual(await (await send("/api/setup")).json(), { mode: "manual", step: "done" });
    assert.equal((await send("/api/session")).status, 401);
    assert.equal(new URL((await send("/login")).headers.get("Location")!).origin, "https://github.com");
    assert.equal((await send("/callback?state=w.unknown&code=x")).headers.get("Location"), "/?signin=expired");
    assert.equal(await (await send("/")).text(), "the web interface");
    const metadata = (await (await send("/.well-known/oauth-protected-resource/mcp")).json()) as { resource: string };
    assert.equal(metadata.resource, `${BASE}/mcp`);
  });

  it("works with a PUBLIC_URL typed by hand, and without one that is no address", async () => {
    for (const [typed, base] of [["memory.test", BASE], ["https://Memory.TEST/", BASE], [" https://memory.test/app ", BASE], ["not an address", BASE]] as const) {
      env.PUBLIC_URL = typed;
      const metadata = (await (await send("/.well-known/oauth-protected-resource/mcp")).json()) as { resource: string };
      assert.equal(metadata.resource, `${base}/mcp`, typed);
    }
  });

  it("answers in the asker's own way when the storage doesn't answer", async () => {
    env = { OAUTH_KV: kv } as unknown as Env;
    kv.failing.add("get install:v1");
    const [mcp, api, page] = [await send("/mcp", { method: "POST", body: "{}" }), await send("/api/session"), await send("/authorize")];
    assert.deepEqual([mcp.status, api.status, page.status], [503, 503, 503]);
    assert.equal(((await mcp.json()) as { jsonrpc: string }).jsonrpc, "2.0");
    assert.equal(((await api.json()) as { code: string }).code, "storageFailed");
    assert.match(page.headers.get("Content-Type") ?? "", /text\/html/);
  });

  it("reads the installation once for each request", async () => {
    env = { OAUTH_KV: kv, OWNER_GITHUB_LOGIN: "me" } as unknown as Env;
    let reads = 0;
    const get = kv.get.bind(kv);
    kv.get = async (key: string, options?: unknown) => {
      if (key === "install:v1") reads++;
      return get(key, options);
    };
    await send("/api/setup");
    assert.equal(reads, 1);
  });
});
