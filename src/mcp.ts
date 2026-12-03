/**
 * The protected /mcp endpoint. Stateless Streamable HTTP: every request gets a
 * fresh MCP server and transport, so nothing has to live between requests
 * (no Durable Objects), and JSON responses instead of open SSE streams.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { CfWorkerJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/cfworker";
import { type AuthProps, type Env, SCOPE_READ, SCOPE_WRITE } from "./env.ts";
import { type CacheKV, GitHubStore, type StoreOptions } from "./store.ts";
import { parseProtectedPaths, registerMemoryTools, SERVER_INSTRUCTIONS } from "./tools.ts";

export const SERVER_NAME = "one-ai-memory";
export const SERVER_VERSION = "0.1.0";

export type McpEnv = Pick<
  Env,
  "MEMORY_REPO" | "MEMORY_BRANCH" | "GITHUB_TOKEN" | "ALLOWED_GITHUB_USER_ID" | "PROTECTED_PATHS"
> & {
  OAUTH_KV?: CacheKV;
};

export interface McpAuth {
  props: AuthProps;
  scope: readonly string[];
}

export async function handleMcp(
  request: Request,
  env: McpEnv,
  auth: McpAuth,
  fetchImpl?: StoreOptions["fetch"],
): Promise<Response> {
  if (request.method !== "POST") {
    // No server-initiated streams or sessions in stateless mode (allowed by the MCP spec).
    return new Response("Method Not Allowed", { status: 405, headers: { Allow: "POST" } });
  }
  // Defense in depth: the token must belong to the one allowed GitHub account
  // as configured *now*, even if it was issued before a configuration change.
  if (auth.props?.githubId !== env.ALLOWED_GITHUB_USER_ID.trim() || !auth.scope.includes(SCOPE_READ)) {
    return new Response("Forbidden", { status: 403 });
  }

  const store = new GitHubStore({
    repo: env.MEMORY_REPO,
    branch: env.MEMORY_BRANCH,
    token: env.GITHUB_TOKEN,
    cache: env.OAUTH_KV,
    fetch: fetchImpl,
  });
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { instructions: SERVER_INSTRUCTIONS, jsonSchemaValidator: new CfWorkerJsonSchemaValidator() },
  );
  registerMemoryTools(server, store, {
    ...auth.props,
    canWrite: auth.scope.includes(SCOPE_WRITE),
    protectedPaths: parseProtectedPaths(env.PROTECTED_PATHS),
  });

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}
