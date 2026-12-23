/** Where the wizard stands. Public: a visitor sees what the first steps need, the owner everything. */

import type { SetupError, SetupStatus, SetupStep } from "../api-types.ts";
import { type AppCredentials, appStatus as fetchAppStatus } from "../githubapp.ts";
import type { GithubFetch } from "../github.ts";
import { LAYOUTS } from "../layouts.ts";
import { readSession } from "../session.ts";
import type { SetupRequest } from "./request.ts";

const appChecks = new Map<number, { status: "alive" | "gone"; at: number }>();
const APP_CHECK_MS = 5 * 60_000;

/** Whether GitHub still knows the app: asked at most every five minutes per app, unless `fresh`. */
export async function appStatus(app: AppCredentials, fetchImpl: GithubFetch, fresh = false): Promise<"alive" | "gone"> {
  const known = appChecks.get(app.id);
  if (!fresh && known && Date.now() - known.at < APP_CHECK_MS) return known.status;
  const result = await fetchAppStatus(app, fetchImpl);
  appChecks.set(app.id, { status: result, at: Date.now() });
  return result;
}

/** The app was just created: no need to ask. */
export function appIsAlive(app: AppCredentials): void {
  appChecks.set(app.id, { status: "alive", at: Date.now() });
}

/** Forgets what is known about apps: GitHub just refused one (and for the tests). */
export function forgetAppChecks(): void {
  appChecks.clear();
}

export async function setupStatus({ request, env, rt, lang: uiLang, fetch }: SetupRequest): Promise<SetupStatus> {
  const inst = rt.installation;
  const signedIn = !!(await readSession(request, env, rt.allowedUserId));
  const gone = !!inst?.app && (await appStatus(inst.app, fetch)) === "gone";
  let step: SetupStep;
  if (!inst?.app || !inst.owner || gone) step = "github";
  else if (!signedIn) step = inst.completedAt ? "done" : "signin";
  else if (!inst.repo || !inst.seeded) step = "repo";
  else if (!inst.profileDone) step = "profile";
  else if (!inst.completedAt) step = "connect";
  else step = "done";
  const lang = inst?.lang ?? uiLang;
  const { name: repoName, description } = LAYOUTS[lang].repo;
  // Only the owner sees what the installation is made of; visitors see what the first steps need.
  const owner = signedIn && !gone;
  return {
    mode: "wizard",
    step,
    signedIn,
    ownerLogin: signedIn || !inst?.completedAt || gone ? rt.ownerLogin : null,
    ownerMissing: !rt.ownerLogin,
    lang: inst?.lang ?? null,
    mcpUrl: `${rt.baseUrl}/mcp`,
    newRepoUrl: `https://github.com/new?${new URLSearchParams({ name: repoName, visibility: "private", description, owner: "@me" })}`,
    installUrl: owner && inst?.app ? `https://github.com/apps/${encodeURIComponent(inst.app.slug)}/installations/new` : null,
    installationUrl: owner && inst?.installationId ? `https://github.com/settings/installations/${inst.installationId}` : null,
    app: owner && inst?.app ? { name: inst.app.name, htmlUrl: inst.app.htmlUrl } : null,
    repo: owner ? (inst?.repo ?? null) : null,
    repoCandidates: owner ? (inst?.repoCandidates ?? []) : [],
    publicRepos: owner ? (inst?.publicRepos ?? []) : [],
    codeRepo: owner ? (inst?.codeRepo ?? null) : null,
    error: gone ? "app_gone" : signedIn ? ((inst?.error as SetupError | undefined) ?? null) : null,
  };
}
