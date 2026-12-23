/**
 * Token connections: tokens the owner creates for cloud agents, stored only as
 * their hash, renewed while they are used, listed and revoked like connections.
 */

import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { saveAccess } from "../src/access.ts";
import { StorageError } from "../src/errors.ts";
import { bearerToken, handleTokenMcp, type McpEnv, tokenRequest } from "../src/mcp.ts";
import { saveName } from "../src/names.ts";
import { createToken, findToken, hashToken, isToken, listTokens, MAX_TOKENS, regenerateToken, renewToken, revokeToken, TOKEN_TTL_SECONDS } from "../src/tokens.ts";
import { FakeGitHub, FakeKV } from "./helpers.ts";

const NOW = Date.parse("2026-12-08T12:00:00Z");
const HOUR = 3_600_000;
const OWNER = { githubId: "42", login: "me" };

let kv: FakeKV;

beforeEach(() => {
  kv = new FakeKV();
});

/** Every key and value in KV, as one string: the token must never appear in it. */
const everything = () => [...kv.data].map(([key, value]) => `${key}=${value}`).join("\n");

describe("token storage", () => {
  it("creates a token shown once and stores only its hash", async () => {
    const created = await createToken(kv, OWNER, "Codex cloud", NOW);
    assert.ok(created);
    assert.match(created.token, /^oam_[A-Za-z0-9_-]{43}$/);
    assert.equal(isToken(created.token), true);
    const key = `token:v1:${await hashToken(created.token)}`;
    assert.equal(kv.ttls.get(key), TOKEN_TTL_SECONDS);
    assert.equal(TOKEN_TTL_SECONDS, 7_776_000);
    assert.equal(everything().includes(created.token), false);
    assert.equal(everything().includes(created.token.slice(4)), false);
    const record = (await kv.get(key, "json")) as Record<string, string>;
    assert.equal(record.label, "Codex cloud");
    assert.equal(record.githubId, "42");
    assert.equal(record.login, "me");
    assert.equal(record.connectionId, created.connectionId);
    assert.match(created.connectionId, /^[0-9a-f-]{36}$/);
    assert.equal(record.createdAt, new Date(NOW).toISOString());
    assert.equal(record.renewedAt, record.createdAt);
  });

  it("finds a token without writing, and renews it at most once a day", async () => {
    const created = (await createToken(kv, OWNER, "Codex cloud", NOW))!;
    const puts = kv.puts;
    const found = (await findToken(kv, created.token))!;
    assert.equal(found.connectionId, created.connectionId);
    assert.equal(kv.puts, puts, "finding never writes");
    await renewToken(kv, created.token, found, NOW + 2 * HOUR);
    assert.equal(kv.puts, puts, "no write within a day");
    await renewToken(kv, created.token, found, NOW + 25 * HOUR);
    assert.equal(kv.puts, puts + 1, "one renewal after a day");
    const key = `token:v1:${await hashToken(created.token)}`;
    assert.equal(kv.ttls.get(key), TOKEN_TTL_SECONDS);
    assert.equal(((await kv.get(key, "json")) as { renewedAt: string }).renewedAt, new Date(NOW + 25 * HOUR).toISOString());
  });

  it("refuses unknown and malformed tokens", async () => {
    await createToken(kv, OWNER, "Codex cloud", NOW);
    assert.equal(await findToken(kv, `oam_${"x".repeat(43)}`), null);
    let reads = 0;
    const counting = Object.assign(Object.create(kv) as FakeKV, {
      get: (key: string, type: "json") => {
        reads++;
        return kv.get(key, type);
      },
    });
    assert.equal(await findToken(counting, "ghp_abc"), null);
    assert.equal(await findToken(counting, "oam_short"), null);
    assert.equal(reads, 0, "a malformed token costs no KV read");
    assert.equal(isToken("oam_short"), false);
  });

  it("never brings back a revoked token from a stale read, even when its renewal is due", async () => {
    const created = (await createToken(kv, OWNER, "Codex cloud", NOW))!;
    const key = `token:v1:${await hashToken(created.token)}`;
    const stale = kv.data.get(key)!;
    await revokeToken(kv, created.connectionId);
    // Another location still has the deleted record in its cache (up to a minute).
    const staleKv = Object.assign(Object.create(kv) as FakeKV, {
      get: (k: string, type: "json") => (k === key ? Promise.resolve(JSON.parse(stale)) : kv.get(k, type)),
    });
    assert.equal(await findToken(staleKv, created.token), null);
    assert.equal(kv.data.has(key), false, "the renewal did not write it back");
  });

  it("refuses a token missing from the list (two writers raced), so it can't work unseen", async () => {
    const created = (await createToken(kv, OWNER, "Codex cloud", NOW))!;
    await kv.put("tokens:v1", "[]");
    assert.equal(await findToken(kv, created.token), null);
  });

  it("keeps answering when the renewal write fails (KV's daily writes used up)", async () => {
    const created = (await createToken(kv, OWNER, "Codex cloud", NOW))!;
    kv.failing.add("put");
    const found = (await findToken(kv, created.token))!;
    assert.equal(found.connectionId, created.connectionId);
    await renewToken(kv, created.token, found, NOW + 25 * HOUR); // does not throw
  });

  it("counts each owner's tokens on their own (after a change of owner)", async () => {
    for (let i = 0; i < MAX_TOKENS; i++) await createToken(kv, OWNER, `Agent ${i}`, NOW + i);
    assert.equal(await createToken(kv, OWNER, "One too many", NOW + 100), null);
    assert.ok(await createToken(kv, { githubId: "7", login: "new-owner" }, "Codex cloud", NOW + 200));
  });

  it("never leaves a token working unseen when two are created at the same moment", async () => {
    const [a, b] = await Promise.all([createToken(kv, OWNER, "First", NOW), createToken(kv, OWNER, "Second", NOW)]);
    const listed = new Set((await listTokens(kv)).map((t) => t.connectionId));
    for (const created of [a!, b!]) {
      assert.equal((await findToken(kv, created.token)) !== null, listed.has(created.connectionId));
    }
  });

  it("lists live tokens and skips expired ones without writing", async () => {
    const a = (await createToken(kv, OWNER, "Codex cloud", NOW))!;
    const b = (await createToken(kv, OWNER, "Antigravity", NOW + 1))!;
    kv.data.delete(`token:v1:${await hashToken(b.token)}`); // expired: KV dropped it
    const puts = kv.puts;
    const listed = await listTokens(kv);
    assert.deepEqual(
      listed.map((t) => [t.connectionId, t.label]),
      [[a.connectionId, "Codex cloud"]],
    );
    assert.equal(kv.puts, puts);
  });

  it(`stops at ${MAX_TOKENS} tokens`, async () => {
    assert.equal(MAX_TOKENS, 20);
    const made = [];
    for (let i = 0; i < MAX_TOKENS; i++) made.push((await createToken(kv, OWNER, `Agent ${i}`, NOW + i))!);
    assert.equal(made.every(Boolean), true);
    assert.equal(await createToken(kv, OWNER, "One too many", NOW + 100), null);
    kv.data.delete(`token:v1:${await hashToken(made[0]!.token)}`); // one expired
    assert.ok(await createToken(kv, OWNER, "Room again", NOW + 200));
  });

  it("regenerates a token: a new one for the same connection, the old one stops working", async () => {
    const old = (await createToken(kv, OWNER, "Codex cloud", NOW))!;
    const fresh = await regenerateToken(kv, old.connectionId, NOW + 3 * HOUR);
    assert.ok(fresh);
    assert.match(fresh, /^oam_[A-Za-z0-9_-]{43}$/);
    assert.notEqual(fresh, old.token);
    assert.equal(await findToken(kv, old.token), null);
    const record = await findToken(kv, fresh);
    assert.deepEqual(
      [record?.connectionId, record?.label, record?.githubId, record?.createdAt, record?.renewedAt],
      [old.connectionId, "Codex cloud", "42", new Date(NOW).toISOString(), new Date(NOW + 3 * HOUR).toISOString()],
      "same connection, same creation date, its 90 days start over",
    );
    assert.equal(kv.ttls.get(`token:v1:${await hashToken(fresh)}`), TOKEN_TTL_SECONDS);
    assert.deepEqual((await listTokens(kv)).map((t) => t.connectionId), [old.connectionId], "still one connection");
    assert.equal(everything().includes(fresh), false);
    assert.equal(await regenerateToken(kv, "no-such-connection", NOW), null);
  });

  it("keeps the old token working until the new one is in the list", async () => {
    const created = (await createToken(kv, OWNER, "Codex cloud", NOW))!;
    kv.failing.add("put tokens:v1");
    await assert.rejects(regenerateToken(kv, created.connectionId, NOW + HOUR));
    assert.equal((await findToken(kv, created.token))?.connectionId, created.connectionId);
    assert.deepEqual((await listTokens(kv)).map((t) => t.connectionId), [created.connectionId]);

    kv.failing.clear();
    kv.failing.add("delete token:v1");
    const token = (await regenerateToken(kv, created.connectionId, NOW + HOUR))!; // the old record stays, and doesn't work
    assert.equal(await findToken(kv, created.token), null);
    assert.equal((await findToken(kv, token))?.connectionId, created.connectionId);
  });

  it("revokes a token, and drops expired entries from the list", async () => {
    const a = (await createToken(kv, OWNER, "Codex cloud", NOW))!;
    const b = (await createToken(kv, OWNER, "Antigravity", NOW + 1))!;
    kv.data.delete(`token:v1:${await hashToken(b.token)}`);
    assert.equal(await revokeToken(kv, a.connectionId), true);
    assert.deepEqual(await kv.get("tokens:v1", "json"), []);
    assert.equal(kv.data.has(`token:v1:${await hashToken(a.token)}`), false);
    assert.equal(await findToken(kv, a.token), null);
    assert.equal(await revokeToken(kv, a.connectionId), false);
    assert.equal(await revokeToken(kv, b.connectionId), false, "an expired token is gone already");
  });

  it("revokes a token whole or not at all, so that trying again works", async () => {
    const { token, connectionId } = (await createToken(kv, OWNER, "Codex cloud", NOW))!;
    kv.failing.add("put tokens:v1");
    await assert.rejects(revokeToken(kv, connectionId), StorageError);
    assert.equal((await findToken(kv, token))?.connectionId, connectionId, "still listed, and still working");
    kv.failing.clear();
    kv.failing.add("delete ");
    assert.equal(await revokeToken(kv, connectionId), true, "a record left behind opens nothing, and expires on its own");
    assert.equal(await findToken(kv, token), null);
  });

  it("keeps both of two tokens created one after the other", async () => {
    await createToken(kv, OWNER, "First", NOW);
    await createToken(kv, OWNER, "Second", NOW + 1);
    assert.deepEqual((await listTokens(kv)).map((t) => t.label).sort(), ["First", "Second"]);
  });
});

describe("/mcp with a token", () => {
  let github: FakeGitHub;
  let env: McpEnv;
  let token: string;
  let connectionId: string;

  beforeEach(async () => {
    github = new FakeGitHub({
      "context.md": "# Who I am\n\n## Global rules\n\n- Answer in English.\n",
      "projects/blog.md": "# Blog\n\nA static site.\n",
    });
    env = { MEMORY_REPO: github.repo, MEMORY_BRANCH: "main", GITHUB_TOKEN: github.token, ALLOWED_GITHUB_USER_ID: "42", OAUTH_KV: kv };
    ({ token, connectionId } = (await createToken(kv, { githubId: "42", login: "me" }, "Codex cloud"))!);
  });

  /** Exactly what the AGENTS.md block's curl sends: one tools/call, no handshake. */
  function agentCall(message: unknown, options: { authorization?: string; method?: string } = {}) {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    const authorization = options.authorization ?? `Bearer ${token}`;
    if (authorization) headers.Authorization = authorization;
    const method = options.method ?? "POST";
    const request = new Request("https://memory.test/mcp", { method, headers, body: method === "POST" ? JSON.stringify(message) : undefined });
    return handleTokenMcp(request, env, { fetch: github.fetch });
  }

  const tool = (name: string, args: Record<string, unknown> = {}) => ({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });

  async function resultText(response: Response | null) {
    assert.ok(response, "the token path answered");
    assert.equal(response.status, 200);
    const body = (await response.json()) as { result: { content: Array<{ text: string }>; isError?: boolean } };
    return { text: body.result.content.map((c) => c.text).join("\n"), isError: body.result.isError === true };
  }

  it("answers the AGENTS.md curl call with no handshake", async () => {
    const response = await agentCall(tool("memory_context"));
    assert.match(response!.headers.get("Content-Type") ?? "", /application\/json/);
    const { text } = await resultText(response);
    assert.match(text, /This connection: "Codex cloud" \(Token\) · read and write/);
    assert.match(text, /Answer in English/);
    assert.equal(kv.data.has(`usage:v1:${connectionId}`), true);
  });

  it("saves under the token's name", async () => {
    const saved = await resultText(await agentCall(tool("memory_write", { path: "notes/cloud.md", content: "# Cloud\n\nFrom a cloud agent.\n", reason: "Save the task" })));
    assert.equal(saved.isError, false, saved.text);
    assert.deepEqual(github.commits[0]!.author, { name: "Codex cloud", email: "42+me@users.noreply.github.com" });
  });

  it("applies the owner's access and name", async () => {
    await saveAccess(kv, connectionId, { mode: "read", folders: null });
    await saveName(kv, connectionId, "Codex blog");
    const list = (await (await agentCall({ jsonrpc: "2.0", id: 1, method: "tools/list" }))!.json()) as { result: { tools: Array<{ name: string }> } };
    assert.deepEqual(list.result.tools.map((t) => t.name).sort(), ["memory_context", "memory_history", "memory_read", "memory_search"]);
    assert.match((await resultText(await agentCall(tool("memory_context")))).text, /"Codex blog" \(Token\) · read only/);
  });

  it("refuses unknown, revoked and other owners' tokens", async () => {
    const unknown = await agentCall(tool("memory_context"), { authorization: `Bearer oam_${"x".repeat(43)}` });
    assert.equal(unknown?.status, 401);
    assert.equal(unknown?.headers.get("WWW-Authenticate"), null);
    assert.match(JSON.stringify(await unknown!.json()), /copied whole[\s\S]*no longer works|no longer works[\s\S]*copied whole/);
    assert.equal((await agentCall(tool("memory_context"), { authorization: "Bearer oam_short" }))?.status, 401);

    env.ALLOWED_GITHUB_USER_ID = "7";
    assert.equal((await agentCall(tool("memory_context")))?.status, 403);
    env.ALLOWED_GITHUB_USER_ID = "42";

    await revokeToken(kv, connectionId);
    assert.equal((await agentCall(tool("memory_context")))?.status, 401);
  });

  it("leaves every other request to OAuth", async () => {
    assert.equal(await agentCall(tool("memory_context"), { authorization: "" }), null);
    assert.equal(await agentCall(tool("memory_context"), { authorization: "Bearer some-oauth-token" }), null);
    assert.equal(await agentCall(tool("memory_context"), { authorization: "Bearer " }), null);
    assert.equal(await agentCall(tool("memory_context"), { authorization: `Basic ${token}` }), null);
    assert.equal(bearerToken(new Request("https://memory.test/mcp")), null);
  });

  it("takes a token pasted in quotes", async () => {
    const quoted = await agentCall(tool("memory_context"), { authorization: `Bearer "${token}"` });
    assert.match((await resultText(quoted)).text, /"Codex cloud" \(Token\)/);
  });

  it("sends /mcp and anything under it to the token path, nothing else", () => {
    const at = (path: string) => new Request(`https://memory.test${path}`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
    assert.equal(tokenRequest(at("/mcp")), token);
    assert.equal(tokenRequest(at("/mcp/")), token);
    assert.equal(tokenRequest(at("/mcp/sse")), token);
    assert.equal(tokenRequest(at("/mcpx")), null);
    assert.equal(tokenRequest(at("/api/notes")), null);
    assert.equal(tokenRequest(new Request("https://memory.test/mcp", { method: "POST" })), null);
  });

  it("renews a token only after a call the owner check let through", async () => {
    const old = Date.now() - 25 * HOUR;
    const due = (await createToken(kv, { githubId: "42", login: "me" }, "Codex cloud", old))!;
    const key = `token:v1:${await hashToken(due.token)}`;
    const renewedAt = () => (kv.data.get(key) ? (JSON.parse(kv.data.get(key)!) as { renewedAt: string }).renewedAt : null);
    env.ALLOWED_GITHUB_USER_ID = "7";
    assert.equal((await agentCall(tool("memory_context"), { authorization: `Bearer ${due.token}` }))?.status, 403);
    assert.equal(renewedAt(), new Date(old).toISOString(), "a refused call does not keep the token alive");
    env.ALLOWED_GITHUB_USER_ID = "42";
    assert.equal((await agentCall(tool("memory_context"), { authorization: `Bearer ${due.token}` }))?.status, 200);
    assert.ok(Date.parse(renewedAt()!) > old, "an allowed call renews it");
  });

  it("takes a token pasted with extra spaces, and any method", async () => {
    const spaced = await agentCall(tool("memory_context"), { authorization: `bearer   ${token}  ` });
    assert.match((await resultText(spaced)).text, /"Codex cloud" \(Token\)/);
    const get = await agentCall(undefined, { method: "GET" });
    assert.equal(get?.status, 405);
  });
});
