/** Talks MCP to the smoke worker (test/smoke/worker.ts) running under wrangler dev. */

import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const url = new URL(process.argv[2] ?? "http://localhost:8788/mcp");
const client = new Client({ name: "smoke-client", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(url));

const text = async (name: string, args: Record<string, unknown> = {}) => {
  const result = await client.callTool({ name, arguments: args });
  const body = (result.content as Array<{ text: string }>).map((c) => c.text).join("\n");
  assert.notEqual(result.isError, true, `${name}: ${body}`);
  return body;
};

const tools = (await client.listTools()).tools.map((t) => t.name);
assert.equal(tools.length, 7);
assert.match(await text("memory_context"), /runtime di Cloudflare/);
assert.match(await text("memory_append", { path: "diario.md", text: "Ciao da workerd.", reason: "Smoke test" }), /^Created diario\.md/);
assert.match(await text("memory_search", { query: "workerd" }), /diario\.md/);
assert.match(await text("memory_history"), /Smoke test · workerd smoke/);
await client.close();
console.log(`smoke ok: ${tools.length} tools, context/append/search/history work in workerd`);
