/**
 * One AI Memory: one shared memory for all your AI assistants.
 *
 *   /mcp                         the MCP endpoint: OAuth, or a token for cloud agents (src/tokens.ts)
 *   /authorize, /callback        connecting an assistant: consent and GitHub sign-in (src/auth.ts)
 *   /oauth/token, /oauth/register, /.well-known/*   served by the OAuth library
 *   /api/setup, /setup/*         the setup wizard (src/setup/)
 *   /login, /api/*               the web interface's sign-in and API (src/web/); its sign-in also
 *                                comes back to /callback, told apart by its state
 *   anything else                the web interface itself (static assets from dist/web)
 */

import { OAuthProvider, type OAuthResourceAuth } from "@cloudflare/workers-oauth-provider";
import { handleAuth } from "./auth.ts";
import { loadRuntime, type Runtime } from "./config.ts";
import { type AuthProps, type Env, SCOPE_READ, SCOPE_WRITE } from "./env.ts";
import { failure } from "./http.ts";
import { pickLang } from "./i18n.ts";
import { handleMcp, handleTokenMcp, mcpFailure, tokenRequest } from "./mcp.ts";
import type { ServerOptions } from "./open-memory.ts";
import searchModule from "./search.wasm";
import { engineOf, type SearchEngine } from "./semantic/engine.ts";
import { workersAiEmbed } from "./semantic/vectors.ts";
import { handleSetup, isSetupRoute } from "./setup/index.ts";
import { handleWeb, isWebRoute } from "./web/index.ts";

/** The configuration read for each request: the OAuth library calls the handlers below with the same context. */
const runtimes = new WeakMap<ExecutionContext, Runtime>();
const runtimeOf = async (request: Request, env: Env, ctx: ExecutionContext) => runtimes.get(ctx) ?? (await loadRuntime(env, request.url));

let engine: SearchEngine | undefined;
/** What every handler gets. Search by meaning when the Worker has Workers AI: its module is instantiated once per isolate. */
async function optionsOf(request: Request, env: Env, ctx: ExecutionContext) {
  const semantic = env.AI && { engine: (engine ??= engineOf(searchModule)), embed: workersAiEmbed(env.AI) };
  const runtime = await runtimeOf(request, env, ctx);
  return { runtime, semantic, waitUntil: (work: Promise<unknown>) => ctx.waitUntil(work) } satisfies ServerOptions;
}

type Handler = ExportedHandler<Env> & Pick<Required<ExportedHandler<Env>>, "fetch">;

const apiHandler: Handler = {
  async fetch(request, env, ctx) {
    const { props, auth } = ctx as unknown as { props: AuthProps; auth?: OAuthResourceAuth };
    return handleMcp(request, env, { props, scope: auth?.scope ?? [] }, await optionsOf(request, env, ctx));
  },
};

/** Everything the OAuth library does not handle itself. */
const defaultHandler: Handler = {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const options = await optionsOf(request, env, ctx);
    if (isSetupRoute(pathname)) return handleSetup(request, env, options);
    if (isWebRoute(request)) return handleWeb(request, env, options);
    if (pathname === "/authorize" || pathname === "/callback") return handleAuth(request, env, options.runtime, options);
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response("Not found", { status: 404 });
  },
};

let provider: OAuthProvider<Env> | undefined;
let providerBase: string | undefined;

/** Rebuilt when the canonical address changes (it is fixed by the setup wizard, or by PUBLIC_URL). */
function getProvider(base: string): OAuthProvider<Env> {
  if (!provider || providerBase !== base) {
    provider = new OAuthProvider<Env>({
      apiRoute: "/mcp",
      apiHandler,
      defaultHandler,
      authorizeEndpoint: "/authorize",
      tokenEndpoint: "/oauth/token",
      clientRegistrationEndpoint: "/oauth/register",
      clientIdMetadataDocumentEnabled: true,
      scopesSupported: [SCOPE_READ, SCOPE_WRITE],
      resourceMetadata: {
        resource: `${base}/mcp`,
        authorization_servers: [base],
        resource_name: "One AI Memory",
      },
      accessTokenTTL: 3600,
      // A connection stays signed in while it is used at least once every 90 days.
      refreshTokenTTL: 90 * 24 * 3600,
      refreshTokenIdleTTL: 90 * 24 * 3600,
    });
    providerBase = base;
  }
  return provider;
}

const isMcp = ({ pathname }: URL) => pathname === "/mcp" || pathname.startsWith("/mcp/");

export default {
  async fetch(request, env, ctx) {
    try {
      const runtime = await loadRuntime(env, request.url);
      runtimes.set(ctx, runtime);
      // A cloud agent's token (Bearer oam_…) never reaches the OAuth provider.
      const answer = tokenRequest(request) ? await handleTokenMcp(request, env, await optionsOf(request, env, ctx)) : null;
      return answer ?? (await getProvider(runtime.baseUrl).fetch(request, env, ctx));
    } catch (error) {
      return isMcp(new URL(request.url)) ? mcpFailure(error) : failure(request, error, pickLang(request));
    }
  },
} satisfies ExportedHandler<Env>;
