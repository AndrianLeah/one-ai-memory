/**
 * Signing in with GitHub, shared by the two sign-ins: connecting an assistant
 * (src/auth.ts) and opening the web interface (src/session.ts). Only the public
 * profile is read, to compare the numeric user id with the owner's; the
 * GitHub token is revoked right after. The client is the GitHub App the
 * setup wizard created, or the OAuth App of a manual setup.
 */

import { sha256, toBase64Url } from "./bytes.ts";
import { SignInError } from "./errors.ts";
import { GITHUB_API, type GithubFetch, githubHeaders, USER_AGENT } from "./github.ts";

/** The OAuth client used for "sign in with GitHub". */
export interface OAuthClient {
  clientId: string;
  clientSecret: string;
}

/** GitHub's sign-in page, with PKCE. No `scope`: signing in only needs the public profile (the numeric user id). */
export async function githubAuthorizeUrl(client: OAuthClient, redirectUri: string, state: string, verifier: string): Promise<string> {
  const github = new URL("https://github.com/login/oauth/authorize");
  github.searchParams.set("client_id", client.clientId);
  github.searchParams.set("redirect_uri", redirectUri);
  github.searchParams.set("state", state);
  github.searchParams.set("code_challenge", await pkceChallenge(verifier));
  github.searchParams.set("code_challenge_method", "S256");
  github.searchParams.set("allow_signup", "false");
  return github.toString();
}

/** What GitHub sent back, and what the sign-in started with. */
export interface SignInAnswer {
  code: string;
  verifier: string;
  redirectUri: string;
}

/**
 * The account that signed in: the code is exchanged for a token, used once to read the profile, then
 * revoked. The revocation is best effort; `later` keeps it out of the answer's way when given.
 */
export async function githubAccount(
  client: OAuthClient,
  answer: SignInAnswer,
  fetchImpl: GithubFetch,
  later?: (work: Promise<unknown>) => void,
): Promise<{ id: string; login: string }> {
  const token = await exchangeCode(client, answer, fetchImpl);
  const user = await profile(token, fetchImpl);
  const revoked = revoke(client, token, fetchImpl);
  if (later) later(revoked);
  else await revoked;
  return user;
}

async function exchangeCode(client: OAuthClient, { code, verifier, redirectUri }: SignInAnswer, fetchImpl: GithubFetch): Promise<string> {
  const response = await fetchImpl("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": USER_AGENT },
    body: JSON.stringify({
      client_id: client.clientId,
      client_secret: client.clientSecret,
      code,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    }),
  });
  const body = (await response.json().catch(() => ({}))) as { access_token?: string; error?: string };
  if (!response.ok || !body.access_token) throw new SignInError(body.error ?? String(response.status));
  return body.access_token;
}

async function profile(token: string, fetchImpl: GithubFetch): Promise<{ id: string; login: string }> {
  const response = await fetchImpl(`${GITHUB_API}/user`, { headers: githubHeaders(token) });
  if (!response.ok) throw new SignInError(`profile: ${response.status}`);
  const user = (await response.json()) as { id?: number; login?: string };
  if (typeof user.id !== "number" || !user.login) throw new SignInError("profile");
  return { id: String(user.id), login: user.login };
}

async function revoke(client: OAuthClient, token: string, fetchImpl: GithubFetch): Promise<void> {
  try {
    await fetchImpl(`${GITHUB_API}/applications/${encodeURIComponent(client.clientId)}/token`, {
      method: "DELETE",
      headers: githubHeaders(null, { Authorization: `Basic ${btoa(`${client.clientId}:${client.clientSecret}`)}`, "Content-Type": "application/json" }),
      body: JSON.stringify({ access_token: token }),
    });
  } catch (error) {
    console.warn("Could not revoke the GitHub sign-in token", error);
  }
}

const pkceChallenge = async (verifier: string): Promise<string> => toBase64Url(await sha256(verifier));
