/**
 * The setup wizard's server side: from a freshly deployed Worker to a working
 * memory, with nothing typed into configuration files.
 *
 *   GET  /api/setup              where the setup stands (no session needed)
 *   POST /api/setup/github       step 1: the manifest form that creates the GitHub App
 *   GET  /setup/github/callback  GitHub created the app: keep it, then sign the owner in
 *   GET  /setup/installed        GitHub installed the app: back to the wizard, which checks it
 *   POST /api/setup/recheck      look at the app's installation and repositories again
 *   POST /api/setup/repo         choose the repository, when the app sees several
 *   POST /api/setup/profile      step 3: write context.md from "introduce yourself"
 *   POST /api/setup/finish       done: the interface opens
 *
 * Who may set it up: only the GitHub account named in OWNER_GITHUB_LOGIN (asked
 * by the Deploy button). The app it creates must belong to that account; after
 * that, only the owner's session changes anything. Nothing a visitor sends can
 * change the stored installation: step 1 keeps its data under the attempt's own
 * random state, and GitHub's redirects only send the browser back to the wizard.
 * The app sees only the repositories the owner picks ("All repositories" is
 * refused), the memory must be private, and tokens are scoped to it.
 *
 * One-click updates: the owner may also give the app their copy of the project
 * (the repository the Deploy button made), from GitHub's installation settings.
 * GitHub then sends the browser back here, and the recheck recognises the copy
 * (package.json named "one-ai-memory" and a wrangler.jsonc): it is kept as the
 * installation's code repository, never offered as the memory, and may be public.
 * A repository that couldn't be checked is never offered as the memory either, and
 * once the setup is done the memory is never swapped for another repository.
 *
 * Starting over: if the owner deletes the app on GitHub, the wizard notices and
 * offers step 1 again; the new app must belong to the same account.
 */


import type { SetupApi } from "../api-types.ts";
import { installationToken, loadRuntime, writeInstallation } from "../config.ts";
import type { WebEnv } from "../env.ts";
import { GithubAccessError, HttpError } from "../errors.ts";
import { globalFetch } from "../github.ts";
import { installationRepos } from "../githubapp.ts";
import { assertSameOrigin, failure, json, optionalJson, readJson, text } from "../http.ts";
import { pickLang, t } from "../i18n.ts";
import type { ServerOptions } from "../open-memory.ts";
import { appCreated, startApp } from "./app.ts";
import { writeProfile } from "./profile.ts";
import { applyInstallation, chooseRepo, installed } from "./repository.ts";
import { isChosen, ownerOnly, type SetupRequest } from "./request.ts";
import { forgetAppChecks, setupStatus } from "./status.ts";

export { forgetAppChecks };

export const isSetupRoute = (pathname: string): boolean =>
  pathname === "/api/setup" || pathname.startsWith("/api/setup/") || pathname.startsWith("/setup/");

/** The status after a step changed the installation. */
const statusNow = async (setup: SetupRequest) =>
  setupStatus({ ...setup, rt: await loadRuntime(setup.env, setup.request.url, { fetch: setup.fetch }) });

/** The steps that answer JSON; the first one also sets a cookie (startApp). */
const STEPS: { [R in Exclude<keyof SetupApi, "POST /api/setup/github">]: (setup: SetupRequest) => Promise<SetupApi[R]> } = {
  "GET /api/setup": setupStatus,

  /** Looks at the app's installation again: after it was installed, or changed on GitHub. */
  "POST /api/setup/recheck": async (setup) => {
    const inst = await ownerOnly(setup);
    if (!inst.app || !inst.owner) throw new HttpError(409, "notReady");
    const wanted = Number((await optionalJson(setup.request)).installationId);
    await applyInstallation(setup, inst, Number.isSafeInteger(wanted) && wanted > 0 ? wanted : null);
    return statusNow(setup);
  },

  /** Several private repositories: the owner picks the memory. */
  "POST /api/setup/repo": async (setup) => {
    const inst = await ownerOnly(setup);
    const wanted = text((await readJson(setup.request)).repo);
    if (!inst.repoCandidates?.includes(wanted) || !inst.app || !inst.installationId) throw new HttpError(400, "badRequest");
    const listing = await installationToken(setup.env.OAUTH_KV, inst.app, inst.installationId, setup.fetch);
    const repo = (await installationRepos(listing, setup.fetch)).find((candidate) => candidate.fullName === wanted && candidate.private);
    if (!repo) throw new HttpError(409, "badRequest");
    await chooseRepo(setup, inst, repo);
    await writeInstallation(setup.env.OAUTH_KV, inst);
    return statusNow(setup);
  },

  "POST /api/setup/profile": async (setup) => {
    const inst = await ownerOnly(setup);
    if (!inst.seeded || !isChosen(inst)) throw new HttpError(409, "notReady");
    const body = await readJson(setup.request);
    if (body.skip !== true) await writeProfile(setup, inst, body);
    if (!inst.profileDone) await writeInstallation(setup.env.OAUTH_KV, { ...inst, profileDone: true });
    return { ok: true };
  },

  "POST /api/setup/finish": async (setup) => {
    const inst = await ownerOnly(setup);
    if (!inst.seeded || !inst.profileDone) throw new HttpError(409, "notReady");
    if (!inst.completedAt) await writeInstallation(setup.env.OAUTH_KV, { ...inst, completedAt: new Date().toISOString() });
    return { ok: true };
  },
};
const isStep = (route: string): route is keyof typeof STEPS => Object.hasOwn(STEPS, route);

export async function handleSetup(request: Request, env: WebEnv, options: ServerOptions = {}): Promise<Response> {
  const url = new URL(request.url);
  const lang = pickLang(request);
  const fetch = options.fetch ?? globalFetch;
  try {
    const rt = options.runtime ?? (await loadRuntime(env, request.url, { fetch }));
    const route = `${request.method} ${url.pathname}`;
    if (rt.mode === "manual") {
      return route === "GET /api/setup" ? json({ mode: "manual", step: "done" }) : json({ error: t(lang, "notFound") }, 404);
    }
    assertSameOrigin(request, rt);
    const setup: SetupRequest = { request, url, env, rt, lang, fetch };
    if (isStep(route)) return json(await STEPS[route](setup));
    if (route === "POST /api/setup/github") return await startApp(setup);
    if (route === "GET /setup/github/callback") return await appCreated(setup);
    if (route === "GET /setup/installed") return installed(url);
    return json({ error: t(lang, "notFound") }, 404);
  } catch (error) {
    // GitHub stopped accepting the app: ask again on the next status, which then offers to start over.
    if (error instanceof GithubAccessError && error.status === 401) forgetAppChecks();
    return failure(request, error, lang);
  }
}
