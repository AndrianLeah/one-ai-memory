/** What an MCP client must find on the smoke worker (test/smoke/worker.ts), in workerd (client.ts) as in Node (scripts-smoke.test.ts). */

import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const TOOLS = [
  "memory_append",
  "memory_context",
  "memory_delete",
  "memory_edit",
  "memory_history",
  "memory_read",
  "memory_search",
  "memory_write",
];

/** Uses the memory as an assistant would; throws at the first thing that is not as it should be. */
export async function checkServer(transport: StreamableHTTPClientTransport): Promise<void> {
  const client = new Client({ name: "smoke-client", version: "1.0.0" });
  await client.connect(transport);
  const text = async (name: string, args: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: args });
    const body = (result.content as Array<{ text: string }>).map((c) => c.text).join("\n");
    assert.notEqual(result.isError, true, `${name}: ${body}`);
    return body;
  };

  assert.deepEqual((await client.listTools()).tools.map((tool) => tool.name).sort(), TOOLS);
  assert.match(await text("memory_context"), /runtime di Cloudflare/);
  assert.match(await text("memory_append", { path: "diario.md", text: "Ciao da workerd.", reason: "Smoke test" }), /^Created diario\.md/);
  assert.match(await text("memory_search", { query: "workerd" }), /diario\.md/);
  assert.match(await text("memory_history"), /Smoke test · workerd smoke/);
  await client.close();
}
