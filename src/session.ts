/**
 * The owner's session in the web interface, and the sign-in that starts it. A session is a random id
 * in an HttpOnly, Secure, SameSite=Strict cookie; KV keeps only its hash.
 *
 *   GET /login      sign in with GitHub (only the owner's account)
 *   GET /callback   back from GitHub: start a session (shared with the assistants' sign-in,
 *                   src/auth.ts: the web's state starts with "w.")
 */

import { randomToken, sha256Hex } from "./bytes.ts";
import type { Runtime } from "./config.ts";
import type { WebEnv } from "./env.ts";
import type { GithubFetch } from "./github.ts";
import { messagePage } from "./html.ts";
import { cookie, page, readCookie, redirect } from "./http.ts";
import { t } from "./i18n.ts";
import { forgetStored, readStored, writeStored } from "./kv.ts";
import type { Lang } from "./layouts.ts";
import { githubAccount, githubAuthorizeUrl, type OAuthClient } from "./signin.ts";

export interface WebSession {
  githubId: string;
  login: string;
  created: string;
}

/** A session and its id, as the request's cookie names it. */
export interface OpenSession {
  id: string;
  session: WebSession;
}

const SESSION_COOKIE = "__Host-oam-session";
const LOGIN_COOKIE = "__Host-oam-login";
const SESSION_TTL = 30 * 24 * 3600;
/** A session in use is renewed once it is this old, so it only ends after 30 days without use. */
const RENEW_AFTER_MS = 24 * 3600 * 1000;
const LOGIN_TTL = 600;

const sessionKey = async (id: string) => `web-session:v1:${await sha256Hex(id)}`;

// ---- sessions -----------------------------------------------------------------

async function saveSession(env: Pick<WebEnv, "OAUTH_KV">, id: string, session: WebSession): Promise<string> {
  await writeStored(env.OAUTH_KV, await sessionKey(id), session, { expirationTtl: SESSION_TTL });
  return cookie(SESSION_COOKIE, id, SESSION_TTL, "Strict");
}

/** Starts a session for the owner; returns its Set-Cookie header. */
export const createSession = (env: Pick<WebEnv, "OAUTH_KV">, user: { id: string; login: string }): Promise<string> =>
  saveSession(env, randomToken(), { githubId: user.id, login: user.login, created: new Date().toISOString() });

/** The signed-in owner, checked against the configuration as it is now, not as it was at sign-in. */
export async function readSession(request: Request, env: Pick<WebEnv, "OAUTH_KV">, allowedUserId: string | null): Promise<OpenSession | null> {
  const id = readCookie(request, SESSION_COOKIE);
  if (!id || !allowedUserId || !/^[A-Za-z0-9_-]{20,100}$/.test(id)) return null;
  const session = (await readStored(env.OAUTH_KV, await sessionKey(id))) as WebSession | null;
  return session?.githubId === allowedUserId ? { id, session } : null;
}

/**
 * Once a day, starts a session's 30 days over: its Set-Cookie header, or null. Read again just before:
 * a session the owner has ended meanwhile must not come back. Best effort: the session still works.
 */
export async function renewSession(env: Pick<WebEnv, "OAUTH_KV">, { id, session }: OpenSession, now = Date.now()): Promise<string | null> {
  if (now - Date.parse(session.created) < RENEW_AFTER_MS) return null;
  try {
    const current = (await readStored(env.OAUTH_KV, await sessionKey(id))) as WebSession | null;
    if (current?.created !== session.created) return null;
    return await saveSession(env, id, { ...session, created: new Date(now).toISOString() });
  } catch (error) {
    console.warn("Could not renew the session", error);
    return null;
  }
}

/** Forgets a session; returns the header that removes its cookie, the only place its id is kept. */
export async function endSession(env: Pick<WebEnv, "OAUTH_KV">, id: string): Promise<string> {
  await forgetStored(env.OAUTH_KV, await sessionKey(id));
  return cookie(SESSION_COOKIE, "", 0, "Strict");
}

// ---- signing in ---------------------------------------------------------------

/** The web sign-in's states start with this; the assistants' (made by the OAuth library) never contain a dot. */
const WEB_STATE = "w.";
export const isWebState = (state: string | null): boolean => (state ?? "").startsWith(WEB_STATE);

/**
 * What a sign-in started by the setup wizard already knows: the app it just
 * created and its owner. Kept with the sign-in, so finishing it doesn't depend
 * on reading the installation back from KV (which may lag behind).
 */
export interface LoginPin {
  oauth: OAuthClient;
  allowedUserId: string;
  baseUrl: string;
}

const pinKey = (state: string) => `web-login:v1:${state}`;

/**
 * The state and the PKCE verifier stay in this browser's cookie, which also ties GitHub's answer to
 * it: opening /login writes nothing in KV, whoever does it. Only the wizard's sign-in keeps its pin there.
 */
export async function startLogin(env: Pick<WebEnv, "OAUTH_KV">, rt: Runtime, lang: Lang, pin?: LoginPin): Promise<Response> {
  const oauth = pin?.oauth ?? rt.oauth;
  if (!oauth) return page(messagePage(lang, t(lang, "notSetUp"), t(lang, "notSetUpText")), 409);
  const state = `${WEB_STATE}${randomToken()}`;
  const verifier = randomToken();
  if (pin) await writeStored(env.OAUTH_KV, pinKey(state), pin, { expirationTtl: LOGIN_TTL });
  const headers = new Headers({ "Set-Cookie": cookie(LOGIN_COOKIE, `${state}.${verifier}`, LOGIN_TTL, "Lax") });
  return redirect(await githubAuthorizeUrl(oauth, `${pin?.baseUrl ?? rt.baseUrl}/callback`, state, verifier), headers);
}

export async function finishLogin(request: Request, env: WebEnv, rt: Runtime, fetchImpl: GithubFetch): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const back = (query: string, session?: string) => {
    const headers = new Headers({ "Set-Cookie": cookie(LOGIN_COOKIE, "", 0, "Lax") });
    if (session) headers.append("Set-Cookie", session);
    return redirect(`/${query}`, headers);
  };
  const state = params.get("state") ?? "";
  if (params.get("error")) return back("?signin=cancelled");
  const [stateCookie, verifier] = splitLast(readCookie(request, LOGIN_COOKIE) ?? "");
  if (!isWebState(state) || state !== stateCookie) return back("?signin=expired");
  const pin = (await readStored(env.OAUTH_KV, pinKey(state))) as LoginPin | null;
  if (pin) await forgetStored(env.OAUTH_KV, pinKey(state));
  const { oauth, allowedUserId, baseUrl } = pin ?? rt;
  const code = params.get("code");
  if (!verifier || !code || !oauth) return back("?signin=expired");

  const user = await githubAccount(oauth, { code, verifier, redirectUri: `${baseUrl}/callback` }, fetchImpl);
  if (!allowedUserId || user.id !== allowedUserId) {
    console.warn(`Web sign-in refused for GitHub user ${user.login} (${user.id})`);
    return back("?signin=denied");
  }
  return back("", await createSession(env, user));
}

/** "w.<state>.<verifier>" at its last dot. */
function splitLast(value: string): [string, string] {
  const dot = value.lastIndexOf(".");
  return [value.slice(0, Math.max(dot, 0)), value.slice(dot + 1)];
}
