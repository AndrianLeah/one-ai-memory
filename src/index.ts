/**
 * One AI Memory: one shared memory for all your AI assistants.
 *
 *   /mcp                         the MCP endpoint (OAuth-protected)
 *   /authorize, /callback        consent page and GitHub sign-in (src/auth.ts)
 *   /oauth/token, /oauth/register, /.well-known/*   served by the OAuth library
 */

import { OAuthProvider, type OAuthResourceAuth } from "@cloudflare/workers-oauth-provider";
import { authHandler } from "./auth.ts";
import { type AuthProps, type Env, SCOPE_READ, SCOPE_WRITE } from "./env.ts";
import { handleMcp } from "./mcp.ts";

const apiHandler: ExportedHandler<Env> & Pick<Required<ExportedHandler<Env>>, "fetch"> = {
  fetch(request, env, ctx) {
    const { props, auth } = ctx as unknown as { props: AuthProps; auth?: OAuthResourceAuth };
    return handleMcp(request, env, { props, scope: auth?.scope ?? [] });
  },
};

let provider: OAuthProvider<Env> | undefined;
let providerBase: string | undefined;

/** Built on first use because the canonical URL comes from the PUBLIC_URL variable. */
function getProvider(env: Env): OAuthProvider<Env> {
  const base = env.PUBLIC_URL.replace(/\/+$/, "");
  if (!provider || providerBase !== base) {
    provider = new OAuthProvider<Env>({
      apiRoute: "/mcp",
      apiHandler,
      defaultHandler: authHandler,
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
  fetch(request, env, ctx) {
    return getProvider(env).fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
