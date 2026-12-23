/** Connections: tokens for cloud agents, assistants connected with OAuth, their name, access and use. */

import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { hashToken, MAX_TOKENS } from "../src/tokens.ts";
import { handleTokenMcp } from "../src/mcp.ts";
import { BASE, env, github, grants, kv, mcpCall, openMemory, web } from "./web-memory.ts";

beforeEach(openMemory);

describe("token connections", () => {
  /** A cloud agent's call, as the AGENTS.md block sends it. */
  async function tokenCall(token: string) {
    const request = new Request(`${BASE}/mcp`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "memory_context", arguments: {} } }),
    });
    return (await handleTokenMcp(request, env, { fetch: github.fetch }))?.status;
  }
  const keysOf = (connectionId: string) => [...kv.data.keys()].filter((key) => key.endsWith(`:${connectionId}`));

  it("creates a token connection, lists it like the others and revokes it", async () => {
    grants.push({ id: "g1", clientId: "c1", userId: "42", scope: ["memory:read", "memory:write"], metadata: { label: "Claude lavoro", clientName: "Claude", connectionId: "conn-1" }, createdAt: 1_764_700_000 });
    const created = await web("POST", "/api/connections/tokens", { label: "  Codex\ncloud  " });
    assert.equal(created.status, 200);
    assert.equal(created.data.label, "Codex cloud");
    assert.match(created.data.token, /^oam_[A-Za-z0-9_-]{43}$/);
    const id = created.data.id as string;

    const list = (await web("GET", "/api/connections")).data.connections as Array<Record<string, unknown>>;
    const token = list.find((c) => c.id === id)!;
    assert.deepEqual([token.kind, token.label, token.clientName, token.canWrite, token.mode, token.folders], ["token", "Codex cloud", "Token", true, "write", null]);
    assert.equal(list.find((c) => c.id === "g1")!.kind, "oauth");
    assert.equal(JSON.stringify(list).includes(created.data.token), false, "the token is shown only once");

    assert.equal(await tokenCall(created.data.token), 200);
    assert.equal((await web("POST", "/api/connections/rename", { id, label: "Codex blog" })).status, 200);
    assert.equal((await web("POST", "/api/connections/access", { id, mode: "propose", folders: null })).status, 200);
    assert.deepEqual(keysOf(id).sort(), [`connection-access:v1:${id}`, `connection-name:v1:${id}`, `usage:v1:${id}`]);

    assert.equal((await web("POST", "/api/connections/revoke", { id })).status, 200);
    assert.equal(await tokenCall(created.data.token), 401);
    assert.deepEqual(keysOf(id), []);
    assert.equal((await web("GET", "/api/connections")).data.connections.some((c: { id: string }) => c.id === id), false);
    assert.equal((await web("POST", "/api/connections/revoke", { id })).status, 404);
    assert.deepEqual(grants.map((g) => g.id), ["g1"], "OAuth grants untouched");
  });

  it("renames a token connection, sets its access both ways and previews it", async () => {
    const { id } = (await web("POST", "/api/connections/tokens", { label: "Codex cloud" })).data;
    assert.equal((await web("POST", "/api/connections/rename", { id, label: "Codex blog" })).status, 200);
    assert.equal((await web("GET", "/api/connections")).data.connections[0].label, "Codex blog");
    const lowered = await web("POST", "/api/connections/access", { id, mode: "read", folders: ["progetti"] });
    assert.deepEqual([lowered.status, lowered.data.mode, lowered.data.folders], [200, "read", ["progetti/"]]);
    assert.match((await web("GET", `/api/connections/preview?id=${id}`)).data.text, /"Codex blog" \(Token\) · read only/);
    const raised = await web("POST", "/api/connections/access", { id, mode: "write", folders: null });
    assert.deepEqual([raised.status, raised.data.mode], [200, "write"], "the owner granted it, so the owner can raise it");
  });

  it(`refuses an empty name, the ${MAX_TOKENS + 1}st token and other sites`, async () => {
    assert.equal((await web("POST", "/api/connections/tokens", { label: "   " })).status, 400);
    assert.equal((await web("POST", "/api/connections/tokens", { label: "Codex" }, { "Sec-Fetch-Site": "cross-site" })).status, 403);
    for (let i = 0; i < MAX_TOKENS; i++) assert.equal((await web("POST", "/api/connections/tokens", { label: `Agent ${i}` })).status, 200);
    const refused = await web("POST", "/api/connections/tokens", { label: "One too many" });
    assert.deepEqual([refused.status, refused.data.code], [400, "tooManyTokens"]);
    assert.match(refused.data.error, /20 token/);
  });

  it("regenerates a token connection's token, keeping its name, access and history", async () => {
    grants.push({ id: "g1", clientId: "c1", userId: "42", scope: ["memory:read", "memory:write"], metadata: { label: "Claude lavoro", clientName: "Claude", connectionId: "conn-1" }, createdAt: 1_764_700_000 });
    const created = (await web("POST", "/api/connections/tokens", { label: "Codex cloud" })).data;
    await web("POST", "/api/connections/access", { id: created.id, mode: "propose", folders: null });
    assert.equal(await tokenCall(created.token), 200);

    const regenerated = await web("POST", "/api/connections/regenerate", { id: created.id });
    assert.equal(regenerated.status, 200);
    assert.equal(regenerated.data.id, created.id);
    assert.match(regenerated.data.token, /^oam_[A-Za-z0-9_-]{43}$/);
    assert.notEqual(regenerated.data.token, created.token);
    assert.equal(await tokenCall(created.token), 401, "the old token stops working");
    assert.equal(await tokenCall(regenerated.data.token), 200);

    const token = (await web("GET", "/api/connections")).data.connections.find((c: { id: string }) => c.id === created.id);
    assert.deepEqual([token.label, token.mode], ["Codex cloud", "propose"]);
    assert.ok(token.lastUsed, "its history stays");
    assert.equal((await web("POST", "/api/connections/regenerate", { id: "g1" })).status, 404, "OAuth connections have no token to regenerate");
    assert.equal((await web("POST", "/api/connections/regenerate", { id: "nope" })).status, 404);
    assert.equal((await web("POST", "/api/connections/regenerate", { id: created.id }, { "Sec-Fetch-Site": "cross-site" })).status, 403);
  });

  it("keeps a token's name to one line of 40 characters, like a rename", async () => {
    const created = await web("POST", "/api/connections/tokens", { label: `  ${"x".repeat(60)}\nCodex  ` });
    assert.equal(created.status, 200);
    assert.equal(created.data.label, `${"x".repeat(39)}…`);
  });

  it("forgets an expired token", async () => {
    const created = (await web("POST", "/api/connections/tokens", { label: "Codex cloud" })).data;
    assert.equal((await web("GET", "/api/connections")).data.connections.length, 1);
    kv.data.delete(`token:v1:${await hashToken(created.token)}`); // KV dropped it after 90 days unused
    assert.equal((await web("GET", "/api/connections")).data.connections.length, 0);
    assert.equal((await web("POST", "/api/connections/revoke", { id: created.id })).status, 404);
  });
});

describe("connections", () => {
  it("lists connections with their last use, and revokes them", async () => {
    grants.push(
      { id: "g1", clientId: "c1", userId: "42", scope: ["memory:read", "memory:write"], metadata: { label: "Claude lavoro", clientName: "Claude", connectionId: "conn-1" }, createdAt: 1_764_700_000 },
      { id: "g2", clientId: "c2", userId: "42", scope: ["memory:read"], metadata: { label: "Gemini CLI", clientName: "gemini-cli", connectionId: "conn-2" }, createdAt: 1_764_600_000 },
      { id: "g3", clientId: "c3", userId: "99", scope: ["memory:read"], metadata: { label: "Someone else" }, createdAt: 1_764_600_000 },
    );
    await mcpCall("memory_search", { query: "accordatore" }, { connectionId: "conn-1" });
    await mcpCall("memory_search", { query: "accordatore" }, { connectionId: "conn-1" }); // same 10-minute period

    const { data } = await web("GET", "/api/connections");
    assert.deepEqual(
      data.connections.map((c: { id: string; label: string; canWrite: boolean }) => [c.id, c.label, c.canWrite]),
      [["g1", "Claude lavoro", true], ["g2", "Gemini CLI", false]],
    );
    assert.ok(data.connections[0].lastUsed);
    assert.equal(data.connections[0].activity.length, 14);
    assert.equal(data.connections[0].activity.at(-1), 1);
    assert.deepEqual([data.connections[0].chats, data.connections[0].lastLoaded], [{ chats: 1, loaded: 0, first: 0, saved: 0 }, null]);
    assert.equal(data.connections[1].lastUsed, null);

    assert.equal((await web("POST", "/api/connections/revoke", { id: "g1" })).status, 200);
    assert.deepEqual(grants.map((g) => g.id), ["g2", "g3"]);
    assert.equal(kv.data.has("usage:v1:conn-1"), false);
    assert.equal((await web("POST", "/api/connections/revoke", { id: "g3" })).status, 404);

    // Ended is ended: what was kept about it is only taking space.
    kv.failing.add("delete ");
    assert.equal((await web("POST", "/api/connections/revoke", { id: "g2" })).status, 200);
    assert.deepEqual(grants.map((g) => g.id), ["g3"]);
  });

  it("counts the chats that load the memory and save to it, only when a write went through", async () => {
    grants.push({ id: "g1", clientId: "c1", userId: "42", scope: ["memory:read", "memory:write"], metadata: { label: "Claude lavoro", clientName: "Claude", connectionId: "conn-1" }, createdAt: 1_764_700_000 });
    await mcpCall("memory_context", {}, { connectionId: "conn-1" });
    assert.equal((await mcpCall("memory_write", { path: "../outside.md", content: "# No\n", reason: "Try" }, { connectionId: "conn-1" })).isError, true);
    let [connection] = (await web("GET", "/api/connections")).data.connections;
    assert.deepEqual(connection.chats, { chats: 1, loaded: 1, first: 1, saved: 0 });
    assert.ok(connection.lastLoaded);

    assert.equal((await mcpCall("memory_write", { path: "loop.md", content: "# Loop\n", reason: "Save the session" }, { connectionId: "conn-1" })).isError, false);
    [connection] = (await web("GET", "/api/connections")).data.connections;
    assert.deepEqual(connection.chats, { chats: 1, loaded: 1, first: 1, saved: 1 });
  });

  it("changes what a connection may do and see, never past its consent, and previews what it receives", async () => {
    grants.push(
      { id: "g1", clientId: "c1", userId: "42", scope: ["memory:read", "memory:write"], metadata: { label: "Claude lavoro", clientName: "Claude", connectionId: "conn-1" }, createdAt: 1_764_700_000 },
      { id: "g2", clientId: "c2", userId: "42", scope: ["memory:read"], metadata: { label: "Gemini CLI", clientName: "gemini-cli", connectionId: "conn-2" }, createdAt: 1_764_600_000 },
    );
    const set = await web("POST", "/api/connections/access", { id: "g1", mode: "propose", folders: ["progetti", ""] });
    assert.deepEqual([set.status, set.data.mode, set.data.folders], [200, "propose", ["", "progetti/"]]);
    assert.equal((await web("POST", "/api/connections/access", { id: "g2", mode: "write", folders: null })).status, 400, "read-only consent");
    assert.equal((await web("POST", "/api/connections/access", { id: "g1", mode: "admin" })).status, 400);
    assert.equal((await web("POST", "/api/connections/access", { id: "g1", mode: "read", folders: ["../x"] })).status, 400);

    const list = (await web("GET", "/api/connections")).data.connections;
    assert.deepEqual(
      list.map((c: { id: string; mode: string; folders: string[] | null }) => [c.id, c.mode, c.folders]),
      [["g1", "propose", ["", "progetti/"]], ["g2", "read", null]],
    );
    const preview = (await web("GET", "/api/connections/preview?id=g1")).data;
    assert.match(preview.text, /"Claude lavoro" \(Claude\) · propose only/);
    assert.ok(preview.bytes > 100);
    const draft = (await web("GET", `/api/connections/preview?id=g1&mode=read&folders=${encodeURIComponent('["progetti/"]')}`)).data;
    assert.match(draft.text, /· read only[\s\S]*sees only context\.md, proposte\.md and progetti\//);
    assert.equal((await web("GET", "/api/connections/preview?id=g2&mode=write")).data.text.includes("· read only"), true, "never past the consent");

    assert.equal((await web("POST", "/api/connections/revoke", { id: "g1" })).status, 200);
    assert.equal(kv.data.has("connection-access:v1:conn-1"), false);
  });

  it("renames a connection: in the list, in its next commits and in memory_context", async () => {
    grants.push(
      { id: "g1", clientId: "c1", userId: "42", scope: ["memory:read", "memory:write"], metadata: { label: "Claude Desktop Private", clientName: "Claude Code", connectionId: "conn-1" }, createdAt: 1_764_700_000 },
      { id: "g3", clientId: "c3", userId: "99", scope: ["memory:read"], metadata: { label: "Someone else", connectionId: "conn-3" }, createdAt: 1_764_600_000 },
    );
    const renamed = await web("POST", "/api/connections/rename", { id: "g1", label: "  Claude Code   home  " });
    assert.deepEqual([renamed.status, renamed.data.label], [200, "Claude Code home"]);
    const list = await web("GET", "/api/connections");
    assert.equal(list.data.connections[0].label, "Claude Code home");

    // The token still carries the old name: the new one wins in commits and in the context.
    const who = { label: "Claude Desktop Private", clientName: "Claude Code", connectionId: "conn-1" };
    const saved = await mcpCall("memory_append", { path: "diario/2026-12.md", text: "Prova", reason: "Note di sessione" }, who);
    assert.equal(saved.isError, false, saved.text);
    assert.match(github.commits[0]!.message, /\nvia: Claude Code home · Claude Code$/);
    assert.match((await mcpCall("memory_context", {}, who)).text, /This connection: "Claude Code home"/);

    // Empty names, other accounts' connections and strangers are refused.
    assert.equal((await web("POST", "/api/connections/rename", { id: "g1", label: "   " })).status, 400);
    assert.equal((await web("POST", "/api/connections/rename", { id: "g3", label: "Mine" })).status, 404);
    assert.equal((await web("POST", "/api/connections/rename", { id: "g1", label: "X" }, { "Sec-Fetch-Site": "cross-site" })).status, 403);

    // Revoking forgets the name too.
    await web("POST", "/api/connections/revoke", { id: "g1" });
    assert.equal(kv.data.has("connection-name:v1:conn-1"), false);
  });
});
