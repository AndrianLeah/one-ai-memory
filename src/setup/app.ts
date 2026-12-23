/** Step 1: the GitHub App, created on github.com from a manifest, then the owner's sign-in with it. */

import type { SetupApi } from "../api-types.ts";
import { randomToken } from "../bytes.ts";
import { type Installation, publicUrl, writeInstallation } from "../config.ts";
import type { WebEnv } from "../env.ts";
import { HttpError } from "../errors.ts";
import { appManifest, convertManifest } from "../githubapp.ts";
import { cookie, json, optionalJson, readCookie, redirect } from "../http.ts";
import { forgetStored, readStored, writeStored } from "../kv.ts";
import { isLang, type Lang, LAYOUTS } from "../layouts.ts";
import { startLogin } from "../session.ts";
import type { SetupRequest } from "./request.ts";
import { appIsAlive, appStatus } from "./status.ts";

const SETUP_COOKIE = "__Host-oam-setup";
const STATE_TTL = 3600;
const stateKey = (state: string) => `setup-state:v1:${state}`;
const noCookie = () => cookie(SETUP_COOKIE, "", 0, "Lax");

/** What step 1 knows about one attempt, kept under its random state until GitHub comes back. */
interface PendingApp {
  origin: string;
  lang: Lang;
  createdAt: string;
}

export async function startApp({ request, env, rt, lang: uiLang, fetch }: SetupRequest): Promise<Response> {
  const existing = rt.installation;
  if (existing?.app && (await appStatus(existing.app, fetch)) !== "gone") throw new HttpError(409, "badRequest", { code: "app_exists" });
  if (!rt.ownerLogin) throw new HttpError(409, "badRequest", { code: "owner_missing" });
  const body = await optionalJson(request);
  const lang = isLang(body.lang) ? body.lang : uiLang;
  // The address GitHub will send the owner back to: this one, unless PUBLIC_URL pins another.
  const origin = publicUrl(env) ?? new URL(request.url).origin;
  const state = randomToken();
  const pending: PendingApp = { origin, lang, createdAt: new Date().toISOString() };
  await writeStored(env.OAUTH_KV, stateKey(state), pending, { expirationTtl: STATE_TTL });
  const answer: SetupApi["POST /api/setup/github"] = {
    action: `https://github.com/settings/apps/new?state=${encodeURIComponent(state)}`,
    manifest: JSON.stringify(appManifest(origin, rt.ownerLogin, LAYOUTS[lang].repo.app)),
  };
  return json(answer, 200, new Headers({ "Set-Cookie": cookie(SETUP_COOKIE, state, STATE_TTL, "Lax") }));
}

const sameLogin = (a: string, b: string) => a.replace(/^@/, "").toLowerCase() === b.replace(/^@/, "").toLowerCase();

/** KV writes can fail now and then: the app's key exists only in this answer, so try a few times. */
async function persist(env: WebEnv, installation: Installation): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await writeInstallation(env.OAUTH_KV, installation);
      return;
    } catch (error) {
      if (attempt >= 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 200 * attempt));
    }
  }
}

/** The one who may create the app: the account that made the earlier one, whatever its name is now; the first time, OWNER_GITHUB_LOGIN. */
function isOwner(account: { id: string; login: string; type: string }, known: Installation["owner"], expected: string | null): boolean {
  if (account.type !== "User") return false;
  return known ? known.id === account.id : !!expected && sameLogin(account.login, expected);
}

export async function appCreated({ request, url, env, rt, lang, fetch }: SetupRequest): Promise<Response> {
  const back = (query = "") => redirect(`/${query}`, new Headers({ "Set-Cookie": noCookie() }));
  try {
    const state = url.searchParams.get("state") ?? "";
    const code = url.searchParams.get("code") ?? "";
    if (!state || !code || state !== readCookie(request, SETUP_COOKIE)) return back("?setup=expired");
    const key = stateKey(state);
    const pending = (await readStored(env.OAUTH_KV, key)) as PendingApp | null;
    // GitHub sends the owner back to the address the manifest named: it must be this one.
    if (!pending?.origin || new URL(pending.origin).origin !== url.origin) return back("?setup=expired");

    const existing = rt.installation;
    if (existing?.app && (await appStatus(existing.app, fetch, true)) !== "gone") {
      await forgetStored(env.OAUTH_KV, key);
      return back();
    }
    const { app, owner } = await convertManifest(code, fetch);
    await forgetStored(env.OAUTH_KV, key);
    if (!isOwner(owner, existing?.owner, rt.ownerLogin)) {
      console.warn(`Setup: app created by ${owner.login} (${owner.type}), expected ${rt.ownerLogin}`);
      // Nothing is kept: the wizard shows which app to delete, from the address alone.
      return back(`?${new URLSearchParams({ setup: "wrong_account", app: app.slug, account: owner.login, type: owner.type })}`);
    }
    const next: Installation = { origin: pending.origin, lang: pending.lang, createdAt: pending.createdAt, app, owner: { id: owner.id, login: owner.login } };
    await persist(env, next);
    appIsAlive(app);
    // Straight on to "sign in with GitHub" with the new app, so the next steps know it is the owner.
    const signIn = await startLogin(env, rt, lang, {
      oauth: { clientId: app.clientId, clientSecret: app.clientSecret },
      allowedUserId: owner.id,
      baseUrl: pending.origin,
    });
    signIn.headers.append("Set-Cookie", noCookie());
    return signIn;
  } catch (error) {
    console.error("Setup: creating the GitHub App failed", error);
    return back("?setup=failed");
  }
}
