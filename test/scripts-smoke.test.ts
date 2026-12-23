/** The smoke test of `npm run smoke:client`, run here in Node too, so it can't fall behind the server unnoticed. */

import { it } from "node:test";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { checkServer } from "./smoke/checks.ts";
import worker from "./smoke/worker.ts";

it("the smoke worker passes the smoke client's checks", async () => {
  const fetchWorker = (url: string | URL, init?: RequestInit) => worker.fetch(new Request(url, init));
  await checkServer(new StreamableHTTPClientTransport(new URL("http://localhost/mcp"), { fetch: fetchWorker }));
});
