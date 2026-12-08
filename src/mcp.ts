/**
 * The protected /mcp endpoint. Stateless Streamable HTTP: every request gets a
 * fresh MCP server and transport, so nothing has to live between requests
 * (no Durable Objects), and JSON responses instead of open SSE streams.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { CfWorkerJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/cfworker";
import { type ConfigEnv, type Lang, loadRuntime } from "./config.ts";
import { effectiveMode, readAccess } from "./access.ts";
import { type AuthProps, type Env, SCOPE_READ, SCOPE_WRITE } from "./env.ts";
import { readName } from "./names.ts";
import { refreshAfter, type Semantic, type SemanticDeps, type SemanticKV } from "./semantic.ts";
import { loadSettings } from "./settings.ts";
import { GitHubStore, type StoreOptions } from "./store.ts";
import { LAYOUTS, memoryLangOf } from "./templates.ts";
import { registerMemoryTools, SERVER_INSTRUCTIONS } from "./tools.ts";
import { recordUse } from "./usage.ts";
import { VERSION } from "./version.ts";

export const SERVER_NAME = "one-ai-memory";
/** From package.json, like everything that names this server's version. */
export const SERVER_VERSION = VERSION;

export type McpEnv = ConfigEnv & Pick<Env, "PROTECTED_PATHS" | "MEMORY_API_TOKEN">;

export interface McpAuth {
  props: AuthProps;
  scope: readonly string[];
}

export interface McpOptions {
  /** GitHub API fetch: tests and the smoke worker pass an in-memory GitHub. */
  fetch?: StoreOptions["fetch"];
  /** Keeps background work (the usage record, the search index) alive after the response. */
  waitUntil?: (promise: Promise<unknown>) => void;
  /** Search by meaning: the Worker's entry passes it when the Worker has Workers AI. */
  semantic?: SemanticDeps;
}

/** Constant-time equality on arbitrary-length strings via SHA-256 digests (avoids length leaks). */
async function timingSafeEqualStrings(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [da, db] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  const ba = new Uint8Array(da);
  const bb = new Uint8Array(db);
  let diff = 0;
  for (let i = 0; i < ba.length; i++) diff |= ba[i]! ^ bb[i]!;
  return diff === 0;
}

/** Returns true when the request carries a Bearer token matching `expected` in constant time. */
export async function matchApiToken(request: Request, expected: string | undefined): Promise<boolean> {
  const token = expected?.trim();
  if (!token) return false;
  const auth = request.headers.get("Authorization");
  if (!auth) return false;
  const m = /^Bearer\s+(\S+)$/i.exec(auth.trim());
  if (!m) return false;
  return timingSafeEqualStrings(m[1]!, token);
}

/**
 * Handles POST /mcp authenticated with the optional static MEMORY_API_TOKEN.
 * Returns null when the request does not match (so OAuthProvider handles OAuth tokens
 * and unauthorized responses as usual).
 */
export async function handleBearerMcp(
  request: Request,
  env: McpEnv,
  options: McpOptions = {},
): Promise<Response | null> {
  if (request.method !== "POST") return null;
  if (new URL(request.url).pathname !== "/mcp") return null;
  if (!(await matchApiToken(request, env.MEMORY_API_TOKEN))) return null;
  const rt = await loadRuntime(env, request.url, { fetch: options.fetch });
  const auth: McpAuth = {
    props: {
      githubId: rt.allowedUserId ?? "",
      login: rt.installation?.owner?.login ?? env.OWNER_GITHUB_LOGIN ?? "owner",
      label: "Cloud API Token",
      clientName: "API Token",
    },
    scope: [SCOPE_READ, SCOPE_WRITE],
  };
  return handleMcp(request, env, auth, options);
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

  let changed = false;
  const store = new GitHubStore({
    repo: rt.repo,
    branch: rt.branch,
    token: await rt.githubToken(),
    cache: env.OAUTH_KV,
    fetch: options.fetch,
    access: rt.access.kind,
    onChange: () => {
      changed = true;
    },
  });
  // Read before the transport takes the body: which tools this request calls, for the usage record.
  const tools = await calledTools(request.clone());
  const settings = await loadSettings(env.OAUTH_KV, env.PROTECTED_PATHS);
  const semantic: Semantic | null =
    options.semantic && settings.semanticSearch && env.OAUTH_KV ? { ...options.semantic, kv: env.OAUTH_KV as unknown as SemanticKV } : null;
  // The wizard stores the memory's language (from its own files when it already existed).
  const layout = LAYOUTS[rt.installation?.lang ?? (await manualMemoryLang(store))];
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { instructions: SERVER_INSTRUCTIONS, jsonSchemaValidator: new CfWorkerJsonSchemaValidator() },
  );
  // A name the owner gave the connection later wins over the one chosen at consent.
  const label = (await readName(env.OAUTH_KV, auth.props.connectionId)) ?? auth.props.label;
  // What the owner lets it do now, never more than its consent granted.
  const access = await readAccess(env.OAUTH_KV, auth.props.connectionId);
  const mode = effectiveMode(auth.scope.includes(SCOPE_WRITE), access);
  registerMemoryTools(server, store, {
    ...auth.props,
    label,
    canWrite: mode !== "read",
    proposeOnly: mode === "propose",
    folders: access?.folders ?? null,
    protectedPaths: settings.protectedPaths,
    blockSensitive: settings.blockSensitive,
    proposalsFile: layout.proposals,
    projectsFolder: layout.projects,
    lessonsFile: layout.lessons,
    journalFolder: layout.journal,
    projectTemplate: layout.projectTemplate,
    semantic,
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
    // After the response, when it is known whether the memory changed.
    if (env.OAUTH_KV && auth.props.connectionId) {
      const recorded = recordUse(env.OAUTH_KV, auth.props.connectionId, { tools, saved: changed });
      if (options.waitUntil) options.waitUntil(recorded);
      else await recorded;
    }
    // The search index follows the memory, after the response.
    if (semantic && (changed || store.used)) {
      const step = refreshAfter(semantic, () => store.snapshot(), changed);
      if (options.waitUntil) options.waitUntil(step);
      else await step;
    }
  }
}

/** The tools a request calls, in order: one JSON-RPC message or a batch. Anything unreadable calls none. */
export async function calledTools(request: Request): Promise<string[]> {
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

/**
 * Manual mode stores no language: the memory's own file names tell it, else English.
 * The tools then reuse this snapshot; an empty or unreachable memory falls back to
 * English, and the tools explain the problem themselves.
 */
async function manualMemoryLang(store: GitHubStore): Promise<Lang> {
  try {
    return memoryLangOf(Object.keys((await store.snapshot()).files)) ?? "en";
  } catch {
    return "en";
  }
}
