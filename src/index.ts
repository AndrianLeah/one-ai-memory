/**
 * One AI Memory: one shared memory for all your AI assistants.
 *
 *   /mcp                         the MCP endpoint: OAuth, or a token for cloud agents (src/tokens.ts)
 *   /authorize, /callback        connecting an assistant: consent and GitHub sign-in (src/auth.ts)
 *   /oauth/token, /oauth/register, /.well-known/*   served by the OAuth library
 *   /api/setup, /setup/*         the setup wizard (src/setup.ts)
 *   /login, /api/*               the web interface's sign-in and API (src/web.ts); its
 *                                sign-in also comes back to /callback, told apart by a cookie
 *   anything else                the web interface itself (static assets from dist/web)
 */

import { OAuthProvider, type OAuthResourceAuth } from "@cloudflare/workers-oauth-provider";
import { authHandler } from "./auth.ts";
import { loadRuntime } from "./config.ts";
import { type AuthProps, type Env, SCOPE_READ, SCOPE_WRITE } from "./env.ts";
import { bearerToken, handleMcp, handleTokenMcp } from "./mcp.ts";
import searchModule from "./search.wasm";
import { engineOf, type SearchEngine, type SemanticDeps, workersAiEmbed } from "./semantic.ts";
import { handleSetup, isSetupRoute } from "./setup.ts";
import { handleWeb, isWebRoute } from "./web.ts";

let engine: SearchEngine | undefined;
/** Search by meaning, when the Worker has Workers AI: the module is instantiated once per isolate. */
function semanticOf(env: Env): SemanticDeps | undefined {
  if (!env.AI) return undefined;
  engine ??= engineOf(searchModule);
  return { engine, embed: workersAiEmbed(env.AI) };
}

const apiHandler: ExportedHandler<Env> & Pick<Required<ExportedHandler<Env>>, "fetch"> = {
  fetch(request, env, ctx) {
    const { props, auth } = ctx as unknown as { props: AuthProps; auth?: OAuthResourceAuth };
    return handleMcp(request, env, { props, scope: auth?.scope ?? [] }, { waitUntil: (p) => ctx.waitUntil(p), semantic: semanticOf(env) });
  },
};

/** Everything the OAuth library does not handle itself. */
const defaultHandler: ExportedHandler<Env> & Pick<Required<ExportedHandler<Env>>, "fetch"> = {
  fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (isSetupRoute(pathname)) return handleSetup(request, env);
    if (isWebRoute(request)) return handleWeb(request, env, { waitUntil: (p) => ctx.waitUntil(p), semantic: semanticOf(env) });
    if (pathname === "/authorize" || pathname === "/callback") return authHandler.fetch!(request, env, ctx);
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

export default {
  async fetch(request, env, ctx) {
    // A cloud agent's token (Bearer oam_…) never reaches the OAuth provider.
    if (new URL(request.url).pathname === "/mcp" && bearerToken(request)) {
      const answer = await handleTokenMcp(request, env, { waitUntil: (p) => ctx.waitUntil(p), semantic: semanticOf(env) });
      if (answer) return answer;
    }
    const { baseUrl } = await loadRuntime(env, request.url);
    return getProvider(baseUrl).fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
