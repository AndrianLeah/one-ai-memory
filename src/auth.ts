/**
 * Connecting an assistant: the consent page and the GitHub sign-in.
 *
 * Flow (MCP "confused deputy" protections come from the OAuth library):
 *   GET  /authorize  validate the client's request, show the consent page
 *   POST /authorize  user approved: remember the label, redirect to GitHub
 *   GET  /callback   GitHub sent the user back: check it is the allowed
 *                    account, then issue the MCP client its tokens
 * The GitHub token is used once to learn who signed in, then revoked: the
 * server never keeps it. Memory access uses the separate GITHUB_TOKEN secret.
 */

import {
  AuthorizationError,
  authorizationErrorRedirect,
  CimdFetchError,
} from "@cloudflare/workers-oauth-provider";
import { type AuthProps, type Env, SCOPE_READ, SCOPE_WRITE } from "./env.ts";
import { oneLine } from "./guard.ts";
import { consentPage, htmlHeaders, messagePage } from "./html.ts";
import {
  baseUrl,
  exchangeCode,
  fetchGithubUser,
  githubAuthorizeUrl,
  randomToken,
  revokeGithubToken,
  SignInError,
} from "./signin.ts";

interface UpstreamData {
  verifier: string;
  label: string;
  clientName: string;
}

function page(html: string, status = 200, headers?: Headers): Response {
  return new Response(html, { status, headers: htmlHeaders(headers) });
}

export const authHandler: ExportedHandler<Env> = {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    try {
      if (pathname === "/authorize" && request.method === "GET") return await showConsent(request, env);
      if (pathname === "/authorize" && request.method === "POST") return await submitConsent(request, env);
      if (pathname === "/callback" && request.method === "GET") return await finishSignIn(request, env, ctx);
      return new Response("Not found", { status: 404 });
    } catch (error) {
      if (error instanceof AuthorizationError && error.redirectTo) return Response.redirect(error.redirectTo, 302);
      if (error instanceof AuthorizationError) {
        const reason = error.description.replace(/[.\s]*$/, ".");
        return page(messagePage("Richiesta non valida", `${reason} Riprova a collegare il connettore dall'app.`), 400);
      }
      if (error instanceof CimdFetchError) {
        return page(messagePage("App non verificabile", "Non è stato possibile leggere i dati dell'app che chiede l'accesso."), 400);
      }
      if (error instanceof SignInError) return page(messagePage("Accesso con GitHub non riuscito", error.message), 502);
      throw error;
    }
  },
};

async function showConsent(request: Request, env: Env): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER;
  const authRequest = await oauth.parseAuthRequest(request);
  const details = await oauth.describeConsent(authRequest); // first: a failed lookup leaves nothing in KV
  const consent = await oauth.beginConsent(authRequest);
  return page(consentPage(details, consent.handle), 200, consent.headers);
}

async function submitConsent(request: Request, env: Env): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER;
  const form = await request.formData();
  const handle = String(form.get("handle") ?? "");

  if (form.get("decision") !== "approve") {
    const denied = await oauth.denyConsent(request, handle);
    denied.headers.set("Location", denied.redirectTo);
    return new Response(null, { status: 302, headers: denied.headers });
  }

  const scope = form.get("write") === "on" ? [SCOPE_READ, SCOPE_WRITE] : [SCOPE_READ];
  const approved = await oauth.approveConsent(request, handle, { scope });
  const { clientName } = await oauth.describeConsent(approved.request);
  const data: UpstreamData = {
    verifier: randomToken(),
    label: oneLine(String(form.get("label") ?? ""), 40) || oneLine(clientName, 40) || "AI assistant",
    clientName: oneLine(clientName, 60),
  };
  const { state, headers } = await oauth.beginUpstream(approved.request, { data, headers: approved.headers });
  headers.set("Location", await githubAuthorizeUrl(env, `${baseUrl(env)}/callback`, state, data.verifier));
  return new Response(null, { status: 302, headers });
}

async function finishSignIn(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER;
  const resumed = await oauth.finishUpstream<UpstreamData>(request);
  const params = new URL(request.url).searchParams;
  const deny = (description: string) => {
    resumed.headers.set("Location", authorizationErrorRedirect(resumed.request, "access_denied", description));
    return new Response(null, { status: 302, headers: resumed.headers });
  };

  if (params.get("error")) return deny("Sign-in with GitHub was cancelled.");
  const code = params.get("code");
  if (!code) return deny("GitHub returned no authorization code.");

  const githubToken = await exchangeCode(env, code, resumed.data.verifier, `${baseUrl(env)}/callback`);
  const user = await fetchGithubUser(githubToken);
  ctx.waitUntil(revokeGithubToken(env, githubToken));

  if (String(user.id) !== env.ALLOWED_GITHUB_USER_ID.trim()) {
    console.warn(`Sign-in refused for GitHub user ${user.login} (${user.id})`);
    return deny("This GitHub account is not allowed to use this memory.");
  }

  const props: AuthProps = {
    githubId: String(user.id),
    login: user.login,
    label: resumed.data.label,
    clientName: resumed.data.clientName,
    connectionId: crypto.randomUUID(),
  };
  const { redirectTo } = await oauth.completeAuthorization({
    request: resumed.request,
    userId: props.githubId,
    metadata: { label: props.label, clientName: props.clientName, connectionId: props.connectionId },
    scope: resumed.request.scope,
    props,
  });
  resumed.headers.set("Location", redirectTo);
  return new Response(null, { status: 302, headers: resumed.headers });
}
