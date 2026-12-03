/**
 * The protected /mcp endpoint. Stateless Streamable HTTP: every request gets a
 * fresh MCP server and transport, so nothing has to live between requests
 * (no Durable Objects), and JSON responses instead of open SSE streams.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { CfWorkerJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/cfworker";
import { type ConfigEnv, loadRuntime } from "./config.ts";
import { type AuthProps, type Env, SCOPE_READ, SCOPE_WRITE } from "./env.ts";
import { loadSettings } from "./settings.ts";
import { GitHubStore, type StoreOptions } from "./store.ts";
import { LAYOUTS } from "./templates.ts";
import { registerMemoryTools, SERVER_INSTRUCTIONS } from "./tools.ts";
import { recordUse } from "./usage.ts";

export const SERVER_NAME = "one-ai-memory";
export const SERVER_VERSION = "0.1.0";

export type McpEnv = ConfigEnv & Pick<Env, "PROTECTED_PATHS">;

export interface McpAuth {
  props: AuthProps;
  scope: readonly string[];
}

export interface McpOptions {
  /** GitHub API fetch: tests and the smoke worker pass an in-memory GitHub. */
  fetch?: StoreOptions["fetch"];
  /** Keeps background work (the usage record) alive after the response. */
  waitUntil?: (promise: Promise<unknown>) => void;
}

export async function handleMcp(request: Request, env: McpEnv, auth: McpAuth, options: McpOptions = {}): Promise<Response> {
  if (request.method !== "POST") {
    // No server-initiated streams or sessions in stateless mode (allowed by the MCP spec).
    return new Response("Method Not Allowed", { status: 405, headers: { Allow: "POST" } });
  }
  const rt = await loadRuntime(env, request.url, { fetch: options.fetch });
  // Defense in depth: the token must belong to the one allowed GitHub account
  // as configured *now*, even if it was issued before a configuration change.
  if (!rt.allowedUserId || auth.props?.githubId !== rt.allowedUserId || !auth.scope.includes(SCOPE_READ)) {
    return new Response("Forbidden", { status: 403 });
  }
  if (!rt.ready || !rt.repo) return new Response("The memory is not set up yet.", { status: 503 });

  const store = new GitHubStore({
    repo: rt.repo,
    branch: rt.branch,
    token: await rt.githubToken(),
    cache: env.OAUTH_KV,
    fetch: options.fetch,
    access: rt.access.kind,
  });
  if (env.OAUTH_KV && auth.props.connectionId) {
    const recorded = recordUse(env.OAUTH_KV, auth.props.connectionId);
    if (options.waitUntil) options.waitUntil(recorded);
    else await recorded;
  }
  const settings = await loadSettings(env.OAUTH_KV, env.PROTECTED_PATHS);
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { instructions: SERVER_INSTRUCTIONS, jsonSchemaValidator: new CfWorkerJsonSchemaValidator() },
  );
  registerMemoryTools(server, store, {
    ...auth.props,
    canWrite: auth.scope.includes(SCOPE_WRITE),
    protectedPaths: settings.protectedPaths,
    blockSensitive: settings.blockSensitive,
    // The wizard sets the language from the memory's own files when it already existed.
    proposalsFile: LAYOUTS[rt.installation?.lang ?? "it"].proposals,
    projectsFolder: LAYOUTS[rt.installation?.lang ?? "it"].projects,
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
