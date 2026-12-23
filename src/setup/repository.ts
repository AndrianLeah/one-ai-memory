/** Step 2: the owner installs the app on the memory's repository, and the starter notes go in. */

import { type ChosenInstallation, isChosen, memoryOf, type SetupRequest, setupCommit } from "./request.ts";
import { type Installation, installationToken, writeInstallation } from "../config.ts";
import { GithubAccessError, HttpError } from "../errors.ts";
import { findInstallation, getInstallation, type InstallationInfo, type InstalledRepo, installationRepos, repoIdNow } from "../githubapp.ts";
import type { GithubFetch } from "../github.ts";
import { redirect } from "../http.ts";
import { t } from "../i18n.ts";
import { CONTEXT_FILE } from "../layouts.ts";
import { buildContext, starterFiles } from "../templates.ts";
import { detectCopy, pickCopy } from "../update/copies.ts";
import { memoryLangOf } from "../vocabulary.ts";

/**
 * GitHub's redirect after the app is installed. Anyone can open it, so it only
 * sends the browser back to the wizard: there, the owner's session checks it.
 */
export function installed(url: URL): Response {
  const id = url.searchParams.get("installation_id") ?? "";
  const action = url.searchParams.get("setup_action") === "update" ? "update" : "install";
  const query = /^\d{1,15}$/.test(id) ? `?${new URLSearchParams({ installation_id: id, setup_action: action })}` : "";
  return redirect(`/${query}`);
}

/** The owner's installation of the app: the one named (when it is theirs), the known one, or found on GitHub. */
async function ownerInstallation(inst: Installation, wanted: number | null, fetchImpl: GithubFetch): Promise<InstallationInfo | "wrong" | null> {
  const app = inst.app!;
  const ownerId = inst.owner!.id;
  let refused = false;
  for (const id of [wanted, inst.installationId]) {
    if (!id) continue;
    // An id from a redirect can be forged: GitHub says whose installation it is.
    const info = await getInstallation(app, id, fetchImpl);
    if (info?.accountId === ownerId) return info;
    if (id === wanted) refused = true;
  }
  const found = await findInstallation(app, ownerId, fetchImpl);
  return found ?? (refused ? "wrong" : null);
}

/**
 * Checks the owner's installation, recognises the owner's copy of the project among
 * the repositories it covers, then picks the memory among the others.
 */
export async function applyInstallation(setup: SetupRequest, inst: Installation, wanted: number | null): Promise<void> {
  const { env, fetch: fetchImpl } = setup;
  const app = inst.app!;
  const info = await ownerInstallation(inst, wanted, fetchImpl);
  inst.publicRepos = [];
  if (!info || info === "wrong") {
    inst.error = info === "wrong" ? "wrong_install" : "no_repo";
    await writeInstallation(env.OAUTH_KV, inst);
    return;
  }
  inst.installationId = info.id;
  inst.error = null;
  if (info.repositorySelection === "all") {
    // The app could write every repository of the account: the owner narrows it to the memory first.
    inst.error = "all_repos";
    await writeInstallation(env.OAUTH_KV, inst);
    return;
  }
  // Kept now: if a later step fails, "check again" starts from here.
  await writeInstallation(env.OAUTH_KV, inst);

  const listing = await installationToken(env.OAUTH_KV, app, info.id, fetchImpl);
  const given = await installationRepos(listing, fetchImpl);
  const memory = await memoryAmong(inst, given, listing, fetchImpl);
  const { copies, undetermined, skipped } = await findCopies(setup, inst, given);
  // Never the memory, even if it looked like a copy: an update would write the project's code into it.
  const code = pickCopy(
    copies.filter(({ repo }) => repo !== memory),
    setup.url.hostname,
  );
  inst.codeRepo = code?.repo.fullName;
  inst.codeBranch = code?.repo.defaultBranch;
  inst.codeWorker = code?.workerName || undefined;
  // A copy of the project is never the memory, and may be public: it is not counted below. Nor is a
  // repository that couldn't be checked: it may be a copy, so it can't become the memory.
  const unknown = [...undetermined, ...skipped];
  const repos = given.filter((r) => !copies.some((c) => c.repo.fullName === r.fullName) && !unknown.includes(r));
  const privateRepos = repos.filter((r) => r.private);
  // Set up and in use: the memory is never swapped for another repository behind the owner's back.
  const settled = !!inst.completedAt && !!inst.repo && !!inst.seeded;
  if (memory?.private && inst.seeded) {
    // Its name and its branch as they are on GitHub now.
    adopt(inst, memory);
    // No copy found, and some repositories couldn't be looked at: the owner may be waiting for one.
    if (!code && unknown.length) inst.error = undetermined.length ? "copy_check_failed" : "too_many_repos";
  } else if (settled) {
    // The app no longer sees the memory (or it became public): say so, and keep it as it is.
    inst.error = "memory_missing";
    inst.repoCandidates = [];
  } else if (unknown.length) {
    // Fail closed: no memory is chosen (or seeded) while a repository may be a copy of the project.
    inst.error = undetermined.length ? "copy_check_failed" : "too_many_repos";
    inst.repoCandidates = [];
  } else if (repos.length === 0) {
    inst.error = "no_repo";
  } else if (privateRepos.length === 0) {
    inst.error = "repo_public";
    inst.publicRepos = repos.map((r) => r.fullName);
  } else if (privateRepos.length === 1) {
    await chooseRepo(setup, inst, privateRepos[0]!);
  } else {
    inst.repo = undefined;
    inst.seeded = false;
    inst.repoCandidates = privateRepos.map((r) => r.fullName);
  }
  if (!inst.error && privateRepos.length < repos.length) inst.publicRepos = repos.filter((r) => !r.private).map((r) => r.fullName);
  await writeInstallation(env.OAUTH_KV, inst);
}

/** At most this many repositories are opened to recognise a copy of the project (each costs two or three requests). */
const MAX_COPY_CHECKS = 8;

interface CopyCheck {
  copies: Array<{ repo: InstalledRepo; workerName: string }>;
  /** GitHub didn't answer for these: they may be copies. */
  undetermined: InstalledRepo[];
  /** Past MAX_COPY_CHECKS: not opened, so they may be copies too. */
  skipped: InstalledRepo[];
}

/**
 * The copies of the project among the repositories the owner gave the app (the memory,
 * once set up, is not opened). The linked copy is looked at first, then the private
 * repositories (those that could become the memory), then the public ones. Tokens
 * used here can only read.
 */
async function findCopies({ env, fetch: fetchImpl }: SetupRequest, inst: Installation, repos: InstalledRepo[]): Promise<CopyCheck> {
  const isMemory = (r: InstalledRepo) => !!inst.seeded && (r.id === inst.repoId || r.fullName === inst.repo);
  const rank = (r: InstalledRepo) => (r.fullName === inst.codeRepo ? 0 : r.private ? 1 : 2);
  const toCheck = repos.filter((r) => !isMemory(r)).sort((a, b) => rank(a) - rank(b));
  const result: CopyCheck = { copies: [], undetermined: [], skipped: toCheck.slice(MAX_COPY_CHECKS) };
  for (const repo of toCheck.slice(0, MAX_COPY_CHECKS)) {
    try {
      const token = await installationToken(env.OAUTH_KV, inst.app!, inst.installationId!, fetchImpl, repo, "read");
      const copy = await detectCopy(repo, token, fetchImpl);
      if (copy) result.copies.push({ repo, workerName: copy.workerName });
    } catch (error) {
      if (error instanceof GithubAccessError && error.status === 401) throw error; // the app itself is gone
      // GitHub didn't answer for this one: the copy already linked stays linked; any other is looked at next time.
      console.warn(`Setup: could not tell whether ${repo.fullName} is a copy of the project`, error);
      if (repo.fullName === inst.codeRepo) result.copies.push({ repo, workerName: inst.codeWorker ?? "" });
      else result.undetermined.push(repo);
    }
  }
  // Back in GitHub's order: among several copies, "the first" is the first GitHub lists.
  result.copies.sort((a, b) => repos.indexOf(a.repo) - repos.indexOf(b.repo));
  return result;
}

/**
 * Uses a repository as the memory: the starter notes go in, and nothing that is
 * there is overwritten. An existing memory keeps its language and its rules.
 */
export async function chooseRepo(setup: SetupRequest, inst: Installation, repo: InstalledRepo): Promise<void> {
  const { env, fetch } = setup;
  adopt(inst, repo);
  if (!isChosen(inst)) throw new HttpError(409, "notReady");
  // Never a copy of the project, whatever the checks before said: its code is not a memory.
  const token = await installationToken(env.OAUTH_KV, inst.app, inst.installationId, fetch, repo);
  if (await detectCopy(repo, token, fetch)) throw new HttpError(409, "badRequest", { code: "copy_not_memory" });
  await seed(setup, inst);
}

/** The memory's repository by its name and branch on GitHub, and by the id that stays when either changes. */
function adopt(inst: Installation, repo: InstalledRepo): void {
  inst.repo = repo.fullName;
  inst.repoId = repo.id;
  inst.branch = repo.defaultBranch;
  inst.repoCandidates = [];
}

/**
 * The memory among the repositories the owner gave the app: by its id, so a new name on GitHub doesn't
 * lose it. An installation from before the id was kept asks GitHub, which still knows the old name.
 */
async function memoryAmong(inst: Installation, repos: InstalledRepo[], listing: string, fetchImpl: GithubFetch): Promise<InstalledRepo | undefined> {
  if (!inst.repo) return undefined;
  const byId = inst.repoId && repos.find((repo) => repo.id === inst.repoId);
  if (byId) return byId;
  const byName = repos.find((repo) => repo.fullName.toLowerCase() === inst.repo!.toLowerCase());
  if (byName || inst.repoId) return byName;
  const id = await repoIdNow(inst.repo, listing, fetchImpl);
  return repos.find((repo) => repo.id === id);
}

async function seed(setup: SetupRequest, inst: ChosenInstallation): Promise<void> {
  const store = await memoryOf(setup, inst);
  const there = (await store.isEmpty()) ? null : await store.snapshot();
  inst.lang = (there && memoryLangOf([...Object.keys(there.files), ...there.unread])) ?? inst.lang;
  await store.seed(starterFiles(inst.lang), setupCommit(inst.owner, t(inst.lang, "setupSeed")));
  // An existing memory already says who the owner is, unless its context is still the untouched starter one.
  const context = there?.files[CONTEXT_FILE];
  inst.profileDone = context ? !isStarterContext(context.content, inst.lang) : !!there?.unread.includes(CONTEXT_FILE);
  inst.seeded = true;
}

/** Whether context.md is still as the wizard wrote it: nobody added anything to it yet. */
export const isStarterContext = (content: string, lang: Installation["lang"]): boolean =>
  content.replace(/\r\n/g, "\n").trim() === buildContext(lang).trim();
