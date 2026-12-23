/**
 * The protected /mcp endpoint. Stateless Streamable HTTP: every request gets a
 * fresh MCP server and transport, so nothing has to live between requests
 * (no Durable Objects), and JSON responses instead of open SSE streams.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { CfWorkerJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/cfworker";
import { loadRuntime } from "./config.ts";
import { connectionNow, TOKEN_CLIENT } from "./connections.ts";
import { type ConfigEnv, type AuthProps, type Env, SCOPE_READ, SCOPE_WRITE } from "./env.ts";
import { forOwner } from "./errors.ts";
import { sayError } from "./http.ts";
import { after, openMemory, type ServerOptions } from "./open-memory.ts";
import { findToken, renewToken, TOKEN_PREFIX } from "./tokens.ts";
import { registerMemoryTools, SERVER_INSTRUCTIONS } from "./tools/index.ts";
import { recordUse } from "./usage.ts";
import { VERSION } from "./version.ts";
import { layoutOf } from "./vocabulary.ts";

export const SERVER_NAME = "one-ai-memory";
/** From package.json, like everything that names this server's version. */
export const SERVER_VERSION = VERSION;

export type McpEnv = ConfigEnv & Pick<Env, "PROTECTED_PATHS">;

export interface McpAuth {
  props: AuthProps;
  scope: readonly string[];
}

/** An answer without a result, which every client shows to its assistant: what went wrong, in words it can pass on. */
function refusal(status: number, message: string): Response {
  return Response.json({ jsonrpc: "2.0", error: { code: -32001, message }, id: null }, { status, headers: { "Cache-Control": "no-store" } });
}

/** An unexpected failure of the request as a whole: GitHub refused the server, or its storage can't be read. */
export function mcpFailure(error: unknown): Response {
  const known = forOwner(error);
  console.error("MCP request failed", error);
  return refusal(503, known ? sayError(known, "en") : "The memory's server could not answer. Try again in a moment.");
}

/** The token in `Authorization: Bearer oam_…` (any case, spaces and quotes around it trimmed); null for anything else, which OAuth handles. */
export function bearerToken(request: Request): string | null {
  const match = /^bearer\s+(\S+)$/i.exec(request.headers.get("Authorization")?.trim() ?? "");
  const value = match?.[1]?.replace(/^(["'])(.*)\1$/, "$2");
  return value?.startsWith(TOKEN_PREFIX) ? value : null;
}

/** A cloud agent's token on /mcp or anything under it (the OAuth provider's API route): the token path, never OAuth. */
export function tokenRequest(request: Request): string | null {
  const { pathname } = new URL(request.url);
  return pathname === "/mcp" || pathname.startsWith("/mcp/") ? bearerToken(request) : null;
}

/**
 * /mcp for a token connection (src/tokens.ts): null when the request carries no
 * token, so the OAuth provider answers it as before. Whatever its method, a
 * request with a token never reaches the provider, which would start an OAuth
 * flow in apps that connect with a header.
 */
export async function handleTokenMcp(request: Request, env: McpEnv, options: ServerOptions = {}): Promise<Response | null> {
  const token = bearerToken(request);
  if (!token) return null;
  try {
    const record = await findToken(env.OAUTH_KV, token);
    // For the agent, which reads it: no WWW-Authenticate, nothing about OAuth.
    if (!record) {
      return refusal(
        401,
        "This One AI Memory token isn't valid: check it was copied whole. If it was, it no longer works: it was revoked, or it went unused for 90 days. Ask the memory's owner for a new one in Connections.",
      );
    }
    const { githubId, login, label, connectionId } = record;
    const props: AuthProps = { githubId, login, label, clientName: TOKEN_CLIENT, connectionId };
    const response = await handleMcp(request, env, { props, scope: [SCOPE_READ, SCOPE_WRITE] }, options);
    // Refused (another owner now): no renewal, so the token runs out instead of living on.
    if (response.status !== 403) await after(renewToken(env.OAUTH_KV, token, record), options);
    return response;
  } catch (error) {
    return mcpFailure(error);
  }
}

export async function handleMcp(request: Request, env: McpEnv, auth: McpAuth, options: ServerOptions = {}): Promise<Response> {
  if (request.method !== "POST") {
    // No server-initiated streams or sessions in stateless mode (allowed by the MCP spec).
    return new Response("Method Not Allowed", { status: 405, headers: { Allow: "POST" } });
  }
  try {
    return await answer(request, env, auth, options);
  } catch (error) {
    return mcpFailure(error);
  }
}

async function answer(request: Request, env: McpEnv, { props, scope }: McpAuth, options: ServerOptions): Promise<Response> {
  const rt = options.runtime ?? (await loadRuntime(env, request.url, { fetch: options.fetch }));
  // Defense in depth: the token must belong to the one allowed GitHub account
  // as configured *now*, even if it was issued before a configuration change.
  if (!rt.allowedUserId || props?.githubId !== rt.allowedUserId || !scope.includes(SCOPE_READ)) {
    return refusal(403, "This connection may not use the memory: it belongs to another GitHub account.");
  }
  if (!rt.ready || !rt.repo) return refusal(503, "The memory is not set up yet: its owner finishes the setup in the web app.");

  const { connectionId, clientName } = props;
  const memory = openMemory(env, rt, options);
  // Read before the transport takes the body: which tools this request calls, for the usage record.
  const tools = await calledTools(request.clone());
  const [store, settings, semantic, now, layout] = await Promise.all([
    memory.store(),
    memory.settings(),
    memory.semantic(),
    connectionNow(env.OAUTH_KV, { connectionId, label: props.label, granted: scope.includes(SCOPE_WRITE) }),
    // An empty or unreachable memory: the tools explain the problem themselves.
    memory.layout().catch(() => layoutOf("en", [])),
  ]);
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { instructions: SERVER_INSTRUCTIONS, jsonSchemaValidator: new CfWorkerJsonSchemaValidator() },
  );
  registerMemoryTools(server, store, { githubId: props.githubId, login: props.login, clientName, ...now, settings, layout, semantic });

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
    // After the response, when it is known whether the memory changed.
    if (connectionId) await after(recordUse(env.OAUTH_KV, connectionId, { tools, saved: memory.changed() }), options);
    await memory.follow();
  }
}

/** The tools a request calls, in order: one JSON-RPC message or a batch. Anything unreadable calls none. */
export async function calledTools(request: Pick<Request, "json">): Promise<string[]> {
  try {
    const body: unknown = await request.json();
    return (Array.isArray(body) ? body : [body]).flatMap((message) => {
      const { method, params } = (message ?? {}) as { method?: unknown; params?: { name?: unknown } };
      return method === "tools/call" && typeof params?.name === "string" ? [params.name] : [];
    });
  } catch {
    return [];
  }
}
