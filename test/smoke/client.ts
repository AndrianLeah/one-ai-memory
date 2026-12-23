/** Talks MCP to the smoke worker (test/smoke/worker.ts) running under wrangler dev. */

import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { checkServer } from "./checks.ts";

await checkServer(new StreamableHTTPClientTransport(new URL(process.argv[2] ?? "http://localhost:8788/mcp")));
console.log("smoke ok: the tools are all there, and context/append/search/history work in workerd");
