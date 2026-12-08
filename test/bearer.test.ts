/**
 * Tests for optional static Bearer token authentication (MEMORY_API_TOKEN) on POST /mcp,
 * designed for headless and cloud agent sessions (Codex cloud, Antigravity Remote Agents)
 * alongside standard OAuth connections.
 */

import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { handleBearerMcp, matchApiToken, type McpEnv } from "../src/mcp.ts";
import { FakeGitHub, FakeKV } from "./helpers.ts";

const SECRET = "oam_test_static_bearer_token_0123456789abcdef";

let github: FakeGitHub;
let kv: FakeKV;
let env: McpEnv;

beforeEach(() => {
  github = new FakeGitHub({
    "context.md": "# Global rules\n\nKeep notes concise.\n",
    "projects/demo.md": "# Demo\n\nSample project note.\n",
  });
  kv = new FakeKV();
  env = {
    MEMORY_REPO: github.repo,
    MEMORY_BRANCH: "main",
    GITHUB_TOKEN: github.token,
    ALLOWED_GITHUB_USER_ID: "42",
    OAUTH_KV: kv,
    MEMORY_API_TOKEN: SECRET,
  };
});

describe("matchApiToken", () => {
  it("matches an exact Bearer token (case-insensitive scheme)", async () => {
    const req1 = new Request("https://memory.test/mcp", {
      method: "POST",
      headers: { Authorization: `Bearer ${SECRET}` },
    });
    const req2 = new Request("https://memory.test/mcp", {
      method: "POST",
      headers: { Authorization: `bearer ${SECRET}` },
    });
    assert.equal(await matchApiToken(req1, SECRET), true);
    assert.equal(await matchApiToken(req2, SECRET), true);
  });

  it("rejects wrong, shorter, missing or non-Bearer credentials, and unset server secret", async () => {
    const cases: Array<[HeadersInit | undefined, string | undefined]> = [
      [{ Authorization: `Bearer ${SECRET}x` }, SECRET],
      [{ Authorization: "Bearer wrong" }, SECRET],
      [{ Authorization: `Basic ${SECRET}` }, SECRET],
      [undefined, SECRET],
      [{ Authorization: `Bearer ${SECRET}` }, undefined],
      [{ Authorization: `Bearer ${SECRET}` }, "   "],
    ];
    for (const [headers, expected] of cases) {
      const req = new Request("https://memory.test/mcp", { method: "POST", headers });
      assert.equal(await matchApiToken(req, expected), false);
    }
  });
});

describe("handleBearerMcp", () => {
  it("serves full MCP read/write tools over Streamable HTTP when MEMORY_API_TOKEN matches", async () => {
    const transport = new StreamableHTTPClientTransport(new URL("https://memory.test/mcp"), {
      requestInit: { headers: { Authorization: `Bearer ${SECRET}` } },
      fetch: async (url, init) => {
        const res = await handleBearerMcp(new Request(url, init), env, { fetch: github.fetch });
        assert.ok(res, "expected handleBearerMcp to handle authorized POST /mcp");
        return res;
      },
    });
    const client = new Client({ name: "cloud-skill", version: "1.0.0" });
    await client.connect(transport);

    const names = (await client.listTools()).tools.map((t) => t.name).sort();
    assert.deepEqual(names, [
      "memory_append",
      "memory_context",
      "memory_delete",
      "memory_edit",
      "memory_history",
      "memory_read",
      "memory_search",
      "memory_write",
    ]);

    const ctx = await client.callTool({ name: "memory_context", arguments: { project: "demo" } });
    const text = (ctx.content as Array<{ type: string; text: string }>).map((c) => c.text).join("\n");
    assert.match(text, /Keep notes concise/);
    assert.match(text, /Cloud API Token/);
    assert.match(text, /Sample project note/);
  });

  it("returns null for non-matching tokens, non-POST methods, and non-/mcp paths so OAuthProvider stays untouched", async () => {
    const wrongToken = new Request("https://memory.test/mcp", {
      method: "POST",
      headers: { Authorization: "Bearer some-oauth-access-token" },
    });
    const getMethod = new Request("https://memory.test/mcp", {
      method: "GET",
      headers: { Authorization: `Bearer ${SECRET}` },
    });
    const otherPath = new Request("https://memory.test/api/notes", {
      method: "POST",
      headers: { Authorization: `Bearer ${SECRET}` },
    });

    assert.equal(await handleBearerMcp(wrongToken, env, { fetch: github.fetch }), null);
    assert.equal(await handleBearerMcp(getMethod, env, { fetch: github.fetch }), null);
    assert.equal(await handleBearerMcp(otherPath, env, { fetch: github.fetch }), null);
  });

  it("returns 403 when the Worker is not configured with an allowed user yet", async () => {
    const unconfigured: McpEnv = { OAUTH_KV: new FakeKV(), MEMORY_API_TOKEN: SECRET };
    const req = new Request("https://memory.test/mcp", {
      method: "POST",
      headers: { Authorization: `Bearer ${SECRET}` },
    });
    const res = await handleBearerMcp(req, unconfigured, { fetch: github.fetch });
    assert.ok(res);
    assert.equal(res.status, 403);
  });
});
