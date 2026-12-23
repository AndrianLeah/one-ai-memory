/**
 * Connecting an assistant: the consent page and the GitHub sign-in.
 *
 * Flow (MCP "confused deputy" protections come from the OAuth library):
 *   GET  /authorize  validate the client's request, show the consent page
 *   POST /authorize  user approved: remember the label, redirect to GitHub
 *   GET  /callback   GitHub sent the user back: check it is the allowed
 *                    account, then issue the MCP client its tokens
 * The GitHub token is used once to learn who signed in, then revoked: the
 * server never keeps it. The memory is reached with the GitHub App's own tokens.
 */

import {
  AuthorizationError,
  authorizationErrorRedirect,
  CimdFetchError,
} from "@cloudflare/workers-oauth-provider";
import { randomToken } from "./bytes.ts";
import type { Runtime } from "./config.ts";
import { type AuthProps, type Env, SCOPE_READ, SCOPE_WRITE } from "./env.ts";
import { globalFetch } from "./github.ts";
import { consentPage, messagePage } from "./html.ts";
import { errorPage, page, redirect } from "./http.ts";
import { pickLang, t } from "./i18n.ts";
import type { Lang } from "./layouts.ts";
import { MAX_NAME } from "./names.ts";
import { after, type ServerOptions } from "./open-memory.ts";
import { githubAccount, githubAuthorizeUrl } from "./signin.ts";
import { oneLine } from "./text.ts";

interface UpstreamData {
  verifier: string;
  label: string;
  clientName: string;
}

/** /authorize and the assistants' /callback, for the configuration the entry read (rt). */
export async function handleAuth(request: Request, env: Env, rt: Runtime, options: ServerOptions = {}): Promise<Response> {
  const { pathname } = new URL(request.url);
  const lang = pickLang(request);
  try {
    // Nobody can connect an assistant before the memory exists.
    if (!rt.ready || !rt.oauth || !rt.allowedUserId) {
      return page(messagePage(lang, t(lang, "notSetUp"), t(lang, "notSetUpText")), 503);
    }
    const route = `${request.method} ${pathname}`;
    if (route === "GET /authorize") return await showConsent(request, env, lang);
    if (route === "POST /authorize") return await submitConsent(request, env, rt);
    if (route === "GET /callback") return await finishSignIn(request, env, rt, options);
    return new Response("Not found", { status: 404 });
  } catch (error) {
    if (error instanceof AuthorizationError && error.redirectTo) return Response.redirect(error.redirectTo, 302);
    if (error instanceof AuthorizationError) {
      const reason = error.description.replace(/[.\s]*$/, ".");
      return page(messagePage(lang, t(lang, "invalidRequestTitle"), `${reason} ${t(lang, "retryConnector")}`), 400);
    }
    if (error instanceof CimdFetchError) return page(messagePage(lang, t(lang, "appUnverifiable"), t(lang, "appUnverifiableText")), 400);
    return errorPage(error, lang);
  }
}

async function showConsent(request: Request, env: Env, lang: Lang): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER;
  const authRequest = await oauth.parseAuthRequest(request);
  const details = await oauth.describeConsent(authRequest); // first: a failed lookup leaves nothing in KV
  const consent = await oauth.beginConsent(authRequest);
  return page(consentPage(lang, details, consent.handle), 200, consent.headers);
}

async function submitConsent(request: Request, env: Env, rt: Runtime): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER;
  const form = await request.formData();
  const handle = String(form.get("handle") ?? "");

  if (form.get("decision") !== "approve") {
    const denied = await oauth.denyConsent(request, handle);
    return redirect(denied.redirectTo, denied.headers);
  }

  const scope = form.get("write") === "on" ? [SCOPE_READ, SCOPE_WRITE] : [SCOPE_READ];
  const approved = await oauth.approveConsent(request, handle, { scope });
  const { clientName } = await oauth.describeConsent(approved.request);
  const data: UpstreamData = {
    verifier: randomToken(),
    label: oneLine(String(form.get("label") ?? ""), MAX_NAME) || oneLine(clientName, MAX_NAME) || "AI assistant",
    clientName: oneLine(clientName, 60),
  };
  const { state, headers } = await oauth.beginUpstream(approved.request, { data, headers: approved.headers });
  return redirect(await githubAuthorizeUrl(rt.oauth!, `${rt.baseUrl}/callback`, state, data.verifier), headers);
}

async function finishSignIn(request: Request, env: Env, rt: Runtime, options: ServerOptions): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER;
  const resumed = await oauth.finishUpstream<UpstreamData>(request);
  const params = new URL(request.url).searchParams;
  const deny = (description: string) => redirect(authorizationErrorRedirect(resumed.request, "access_denied", description), resumed.headers);

  if (params.get("error")) return deny("Sign-in with GitHub was cancelled.");
  const code = params.get("code");
  if (!code) return deny("GitHub returned no authorization code.");

  const answer = { code, verifier: resumed.data.verifier, redirectUri: `${rt.baseUrl}/callback` };
  const user = await githubAccount(rt.oauth!, answer, options.fetch ?? globalFetch, (revoked) => void after(revoked, options));
  if (user.id !== rt.allowedUserId) {
    console.warn(`Sign-in refused for GitHub user ${user.login} (${user.id})`);
    return deny("This GitHub account is not allowed to use this memory.");
  }

  const props: AuthProps = {
    githubId: user.id,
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
  return redirect(redirectTo, resumed.headers);
}
