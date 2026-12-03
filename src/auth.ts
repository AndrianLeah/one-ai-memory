/**
 * Everything outside /mcp: the consent page and the GitHub sign-in.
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
import { consentPage, homePage, htmlHeaders, messagePage } from "./html.ts";

const USER_AGENT = "one-ai-memory";

interface UpstreamData {
  verifier: string;
  label: string;
  clientName: string;
}

class SignInError extends Error {}

const baseUrl = (env: Env) => env.PUBLIC_URL.replace(/\/+$/, "");

function page(html: string, status = 200, headers?: Headers): Response {
  return new Response(html, { status, headers: htmlHeaders(headers) });
}

export const authHandler: ExportedHandler<Env> = {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    try {
      if (pathname === "/" && request.method === "GET") return page(homePage(baseUrl(env)));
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

  const github = new URL("https://github.com/login/oauth/authorize");
  github.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
  github.searchParams.set("redirect_uri", `${baseUrl(env)}/callback`);
  github.searchParams.set("state", state);
  github.searchParams.set("code_challenge", await pkceChallenge(data.verifier));
  github.searchParams.set("code_challenge_method", "S256");
  github.searchParams.set("allow_signup", "false");
  // No `scope`: signing in only needs the public profile (the numeric user id).
  headers.set("Location", github.toString());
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

  const githubToken = await exchangeCode(env, code, resumed.data.verifier);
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
  };
  const { redirectTo } = await oauth.completeAuthorization({
    request: resumed.request,
    userId: props.githubId,
    metadata: { label: props.label, clientName: props.clientName },
    scope: resumed.request.scope,
    props,
  });
  resumed.headers.set("Location", redirectTo);
  return new Response(null, { status: 302, headers: resumed.headers });
}

async function exchangeCode(env: Env, code: string, verifier: string): Promise<string> {
  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": USER_AGENT },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: `${baseUrl(env)}/callback`,
      code_verifier: verifier,
    }),
  });
  const body = (await response.json().catch(() => ({}))) as { access_token?: string; error?: string };
  if (!response.ok || !body.access_token) {
    throw new SignInError(`GitHub non ha confermato l'accesso (${body.error ?? response.status}). Riprova dal connettore.`);
  }
  return body.access_token;
}

async function fetchGithubUser(token: string): Promise<{ id: number; login: string }> {
  const response = await fetch("https://api.github.com/user", {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": USER_AGENT },
  });
  if (!response.ok) throw new SignInError(`GitHub non ha restituito il profilo (${response.status}).`);
  const user = (await response.json()) as { id?: number; login?: string };
  if (typeof user.id !== "number" || !user.login) throw new SignInError("Profilo GitHub inatteso.");
  return { id: user.id, login: user.login };
}

/** Best effort: the token was only needed to read the user id. */
async function revokeGithubToken(env: Env, token: string): Promise<void> {
  try {
    await fetch(`https://api.github.com/applications/${encodeURIComponent(env.GITHUB_CLIENT_ID)}/token`, {
      method: "DELETE",
      headers: {
        Authorization: `Basic ${btoa(`${env.GITHUB_CLIENT_ID}:${env.GITHUB_CLIENT_SECRET}`)}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": USER_AGENT,
      },
      body: JSON.stringify({ access_token: token }),
    });
  } catch (error) {
    console.warn("Could not revoke the GitHub sign-in token", error);
  }
}

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomToken(): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(32)));
}

async function pkceChallenge(verifier: string): Promise<string> {
  return base64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
}
