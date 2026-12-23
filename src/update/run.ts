/**
 * The one-click update.
 *
 *   POST /api/update  { version }   commit that release to the owner's copy of the project
 *
 * The owner's copy of the project (the repository the Deploy button made, added
 * to the GitHub App's installation) gets the release's files in one commit on
 * its default branch; Workers Builds then rebuilds and redeploys the Worker,
 * keeping its KV data and secrets. Only managed files are written: every file of
 * the project except docs/, design/ and .github/, which are never touched in a
 * copy (the app has no workflows permission anyway). A file the owner changed is
 * replaced (GitHub keeps the old version); a file the owner added stays.
 * wrangler.jsonc keeps the copy's Worker name, OWNER_GITHUB_LOGIN, KV namespace
 * ids, routes and its own extra variables. A release that needs manual steps is
 * never installed with one click, nor jumped over.
 *
 * A release is a bundle (a GitHub Release asset) whose sha256 version.json lists:
 * a gzipped tar without a top-level folder, one-ai-memory-release.json first
 * (the version, every file's git blob sha and mode, the paths earlier releases
 * had and this one dropped), then every managed file.
 *
 * Free plan limits: at most 50 subrequests per request. An update makes about a
 * dozen (token, version list, branch, tree, bundle, wrangler.jsonc, new tree,
 * commit, ref), six more when the branch moved meanwhile, plus one per binary
 * file that changed (at most 30, across both tries). Nothing is hashed except the
 * bundle (sha256) and the merged wrangler.jsonc (git blob sha). Every call to
 * GitHub has a time limit, and every download a size limit.
 */

import type { UpdateResult } from "../api-types.ts";
import { type Bytes, gitBlobSha, readAtMost, sha256Hex, TooLargeError, utf8 } from "../bytes.ts";
import { commitMessage } from "../commits.ts";
import { type Installation, installationToken, writeInstallation } from "../config.ts";
import { GithubAccessError, HttpError } from "../errors.ts";
import { type CommitAuthor, type GithubFetch, USER_AGENT } from "../github.ts";
import type { AppKV } from "../kv.ts";
import { compareVersions, isVersion, MAX_BINARY_CHANGES, MAX_BUNDLE_BYTES } from "../release-format.ts";
import { VERSION } from "../version.ts";
import { type Bundle, BundleError, type BundleFile, textOf, unpackBundle } from "./bundle.ts";
import { checkForUpdates } from "./check.ts";
import { type CopyFiles, CopyRepo, isTimeout, type TreeEntry } from "./copy-repo.ts";
import type { Release } from "./manifest.ts";
import { writePending } from "./pending.ts";
import { mergeWrangler, wranglerValues } from "./wrangler.ts";

const BUNDLE_TIMEOUT_MS = 30_000;

export interface UpdateRequest {
  kv: AppKV;
  installation: Installation;
  fetch: GithubFetch;
  /** The owner: the commit's author. */
  author: CommitAuthor;
  /** The owner's GitHub login, for the commit's "via:" line. */
  login: string;
  /** The running version (tests). */
  current?: string;
}

/**
 * Commits the release `target` to the owner's copy of the project. Errors are
 * HttpErrors with a message key; nothing is written unless the bundle passed
 * every check, and the branch only moves forward.
 */
export async function runUpdate(request: UpdateRequest, target: string): Promise<UpdateResult> {
  const { kv, installation: inst, fetch } = request;
  const current = request.current ?? VERSION;
  // Never the memory: an update only ever writes the project's own code.
  if (!inst.codeRepo || inst.codeRepo.toLowerCase() === inst.repo?.toLowerCase()) throw new HttpError(409, "updateNotLinked");
  if (!isVersion(target)) throw new HttpError(400, "badRequest");
  if (compareVersions(target, current) <= 0) return { ok: true, upToDate: true };
  const release = await oneClickRelease(kv, fetch, current, target);
  const copy = await openCopy(kv, inst, inst.codeRepo, fetch);
  const bundle = await download(release, kv, fetch);

  /** Binary files already uploaded, across both tries. */
  const uploaded = new Set<string>();
  for (let attempt = 1; ; attempt++) {
    const head = await copy.head();
    if (!head) return branchGone(kv, inst, copy);
    const { entries, binary, removed } = await changesFor(bundle, await copy.files(head.tree), copy);
    const uploads = new Set([...uploaded, ...binary.map((file) => file.path)]).size;
    if (uploads > MAX_BINARY_CHANGES) throw new HttpError(413, "updateTooLarge", { count: String(uploads) });
    for (const file of binary) {
      if (!uploaded.has(file.path) && !(await copy.upload(file))) {
        console.warn(`Update: ${file.path} in the bundle of ${target} is not the file its release json describes.`);
        throw new HttpError(502, "updateBundle", { version: target });
      }
      uploaded.add(file.path);
      entries.push({ path: file.path, mode: file.mode, type: "blob", sha: file.sha });
    }
    if (entries.length === 0) return { ok: true, upToDate: true };

    const message = commitMessage(`Update One AI Memory to ${target}`, { label: request.login, client: "web" });
    const commit = await copy.commit(head, entries, { message, author: request.author });
    const moved = await copy.moveTo(commit);
    if (moved === "gone") return branchGone(kv, inst, copy);
    if (moved === "behind") {
      // Someone pushed in between: start again from the new head, once.
      if (attempt < 2) continue;
      throw new HttpError(409, "updateMoved");
    }
    try {
      await writePending(kv, { target, commit, since: new Date().toISOString() });
    } catch (error) {
      // The copy has the update and Cloudflare is publishing it: the page follows it from this answer.
      console.warn("Update: could not remember the update on its way", error);
    }
    return { ok: true, target, commit, changed: entries.length - removed, removed };
  }
}

/** The release `target` as version.json announces it. */
async function oneClickRelease(kv: AppKV, fetchImpl: GithubFetch, current: string, target: string): Promise<Release> {
  let check = await checkForUpdates(kv, fetchImpl, { current });
  let found = check.manifest?.releases.find((r) => r.version === target);
  if (!found) {
    // Announced after this isolate's last look: ask once more (still at most once a minute).
    check = await checkForUpdates(kv, fetchImpl, { force: true, current });
    found = check.manifest?.releases.find((r) => r.version === target);
  }
  if (!found) {
    if (!check.manifest) throw new HttpError(503, "updateCheckFailed");
    throw new HttpError(404, "updateUnknown", { version: target });
  }
  const steps = check.manifest!.releases.filter((r) => compareVersions(r.version, current) > 0 && compareVersions(r.version, target) <= 0);
  // A release with manual steps can't be updated to with one click, nor jumped over: its steps would be missed.
  // Named: the oldest such release, the first the owner has to go through.
  const manual = steps.findLast((r) => r.manual);
  if (manual) throw new HttpError(409, "updateManual", { version: manual.version });
  return found;
}

/** The owner's copy, with a token for it alone. */
async function openCopy(kv: AppKV, inst: Installation, repo: string, fetchImpl: GithubFetch): Promise<CopyRepo> {
  if (!inst.app || !inst.installationId) throw new HttpError(409, "updateNotLinked");
  try {
    const token = await installationToken(kv, inst.app, inst.installationId, fetchImpl, { fullName: repo });
    return new CopyRepo({ repo, branch: inst.codeBranch || "main", token, fetch: fetchImpl });
  } catch (error) {
    if (error instanceof GithubAccessError) throw new HttpError(502, "updateRefused", { repo });
    if (isTimeout(error)) throw new HttpError(504, "updateTimeout");
    throw error;
  }
}

/** The branch is gone: remembers the copy's default branch of today for the next try, and says so. */
async function branchGone(kv: AppKV, inst: Installation, copy: CopyRepo): Promise<never> {
  const next = await copy.defaultBranch();
  if (next && next !== copy.branch) {
    try {
      await writeInstallation(kv, { ...inst, codeBranch: next });
    } catch (error) {
      console.warn("Update: could not remember the copy's new branch", error);
    }
  }
  throw new HttpError(409, "updateBranchGone", { branch: copy.branch, repo: copy.repo });
}

async function download(found: Release, kv: AppKV, fetchImpl: GithubFetch): Promise<Bundle> {
  let bytes: Bytes;
  try {
    // GitHub answers with a redirect to its storage: fetch follows it.
    const response = await fetchImpl(found.bundle, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/octet-stream" },
      redirect: "follow",
      signal: AbortSignal.timeout(BUNDLE_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
    if (Number(response.headers.get("Content-Length") ?? 0) > MAX_BUNDLE_BYTES) throw new TooLargeError("the bundle is too large");
    bytes = await readAtMost(response.body, MAX_BUNDLE_BYTES);
  } catch (error) {
    console.warn(`Update: could not download ${found.bundle}`, error);
    throw new HttpError(502, "updateBundle", { version: found.version });
  }
  try {
    const sha256 = await sha256Hex(bytes);
    if (sha256 !== found.sha256) {
      // Maybe the bundle was published again under the same tag since this isolate read version.json: read it once more.
      const fresh = (await checkForUpdates(kv, fetchImpl, { force: true })).manifest?.releases.find((r) => r.version === found.version);
      if (fresh?.sha256 !== sha256 || fresh.bundle !== found.bundle) throw new BundleError("The bundle's sha256 is not the one version.json lists.");
    }
    return await unpackBundle(bytes, found.version);
  } catch (error) {
    if (!(error instanceof BundleError)) throw error;
    console.warn(`Update: the bundle of ${found.version} was refused: ${error.message}`);
    throw new HttpError(502, "updateBundle", { version: found.version });
  }
}

/** What the bundle changes in the copy: text files and deletions ready to commit, and the binary files to upload first. */
async function changesFor(bundle: Bundle, files: CopyFiles, copy: CopyRepo): Promise<{ entries: TreeEntry[]; binary: BundleFile[]; removed: number }> {
  const entries: TreeEntry[] = [];
  const binary: BundleFile[] = [];
  for (const file of bundle.files) {
    const mine = files.get(file.path);
    let { sha } = file;
    // Decoded only when needed: wrangler.jsonc, and the files that changed.
    let text: string | null | undefined;
    if (file.path === "wrangler.jsonc") {
      const upstream = textOf(file.bytes);
      text = upstream === null ? null : await mergedWrangler(upstream, mine?.sha, copy, bundle.version);
      if (text !== null && text !== upstream) sha = await gitBlobSha(utf8(text));
    }
    if (mine?.sha === sha && mine.mode === file.mode) continue;
    text ??= textOf(file.bytes);
    if (text !== null) entries.push({ path: file.path, mode: file.mode, type: "blob", content: text });
    else binary.push(file);
  }
  const gone = bundle.removed.flatMap((path): TreeEntry[] => {
    const mine = files.get(path);
    return mine ? [{ path, mode: mine.mode, type: "blob", sha: null }] : [];
  });
  return { entries: [...entries, ...gone], binary, removed: gone.length };
}

/** The release's wrangler.jsonc with the owner's values. The copy's Worker name and owner must survive, or Workers Builds would deploy another Worker, without its data. */
async function mergedWrangler(upstream: string, mine: string | undefined, copy: CopyRepo, version: string): Promise<string> {
  if (!mine) return mergeWrangler(upstream, null);
  const current = await copy.textOf(mine, "wrangler.jsonc");
  const merged = mergeWrangler(upstream, current);
  const before = current === null ? {} : wranglerValues(current);
  const after = wranglerValues(merged);
  if (before.name === undefined || after.name !== before.name || (before.owner !== undefined && after.owner !== before.owner)) {
    console.warn(`Update: the wrangler.jsonc of ${copy.repo} could not be merged with ${version}'s.`);
    throw new HttpError(409, "updateWrangler");
  }
  return merged;
}
