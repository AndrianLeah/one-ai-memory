/**
 * Signing in with GitHub, shared by the two sign-ins: connecting an assistant
 * (src/auth.ts) and opening the web interface (src/web.ts). Only the public
 * profile is read, to compare the numeric user id with the owner's; the
 * GitHub token is revoked right after. The client is the GitHub App the
 * setup wizard created, or the OAuth App of a manual setup.
 */

const USER_AGENT = "one-ai-memory";

export class SignInError extends Error {}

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

export async function exchangeCode(client: OAuthClient, code: string, verifier: string, redirectUri: string): Promise<string> {
  const response = await fetch("https://github.com/login/oauth/access_token", {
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
  if (!response.ok || !body.access_token) {
    throw new SignInError(`GitHub did not confirm the sign-in (${body.error ?? response.status}).`);
  }
  return body.access_token;
}

export async function fetchGithubUser(token: string): Promise<{ id: number; login: string }> {
  const response = await fetch("https://api.github.com/user", {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": USER_AGENT },
  });
  if (!response.ok) throw new SignInError(`GitHub did not return the profile (${response.status}).`);
  const user = (await response.json()) as { id?: number; login?: string };
  if (typeof user.id !== "number" || !user.login) throw new SignInError("Unexpected GitHub profile.");
  return { id: user.id, login: user.login };
}

/** Best effort: the token was only needed to read the user id. */
export async function revokeGithubToken(client: OAuthClient, token: string): Promise<void> {
  try {
    await fetch(`https://api.github.com/applications/${encodeURIComponent(client.clientId)}/token`, {
      method: "DELETE",
      headers: {
        Authorization: `Basic ${btoa(`${client.clientId}:${client.clientSecret}`)}`,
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

export function randomToken(): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(32)));
}

async function pkceChallenge(verifier: string): Promise<string> {
  return base64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
}
