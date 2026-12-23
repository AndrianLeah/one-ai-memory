// Publishes a new version of One AI Memory. For the maintainer, on main with a
// clean working tree:
//
//   npm run release -- 0.2.0             asks before pushing or publishing anything
//   npm run release -- 0.2.0 --dry-run   the same up to the question, wherever it is run
//
// 1. Takes the notes from CHANGELOG.md's "## Unreleased" section (see
//    scripts/changelog.ts for the format).
// 2. Makes the commit "Release <version>" on top of main: the version in
//    package.json, package-lock.json and server.json (what the MCP Registry
//    reads), the notes under "## <version> - <date>". It is made apart: main, the
//    folder and the tags stay as they are until the commit is on GitHub.
// 3. Builds the update bundle from that commit (scripts/bundle.ts) and reads it
//    back with the server's own reader.
// 4. After a yes: tags the commit v<version> and pushes both, creates the GitHub
//    release with the notes and the bundle, and pushes "Announce <version>", which
//    adds the release to docs/version.json (what every installation checks). Then
//    main here follows GitHub's.
//
// Before all that it checks what the installations will refuse: docs/version.json
// with the new entry (with the server's own parser), the format of wrangler.jsonc
// that one-click updates rely on, and the number of files that aren't text changed
// since the last release (without a "Manual:" line).
//
// So a release is either not begun or on GitHub. Until the push there is nothing to
// take back; if something fails after it, run the same command again: it goes on
// from what GitHub has. What is done in the folder meanwhile is neither published
// nor in the way.
//
// Needs git, and the GitHub CLI (gh) signed in.

import { isUtf8 } from "node:buffer";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sha256Hex } from "../src/bytes.ts";
import { compareVersions, isManagedPath, isReleaseVersion, MAX_BINARY_CHANGES, MAX_BUNDLE_BYTES } from "../src/release-format.ts";
import { readBundle } from "../src/update/bundle.ts";
import { checkWranglerFormat } from "../src/update/wrangler.ts";
import { type Bundle, buildBundle, earlierReleaseTags, listTree, readBlobs } from "./bundle.ts";
import { addRelease, checkNotes, isoDate, moveUnreleased, readRelease, readUnreleased, type ReleaseNotes, releaseBody, releaseUrl, REPO, versionEntry, versionFileText } from "./changelog.ts";
import { changedFiles, confirm, isAncestor, localShell, runOrThrow, type Shell, Stop } from "./shell.ts";

const MAIN = "main";
/** GitHub's main, as of the last fetch or push. */
const ONLINE_MAIN = `origin/${MAIN}`;
const USAGE = "Usage: npm run release -- <version> [--dry-run]";
const ANNOUNCED = "docs/version.json";

interface Release extends ReleaseNotes {
  version: string;
  tag: string;
  date: string;
  /** "Release <version>": what is tagged and pushed, and what the bundle is built from. */
  commit: string;
}

/** The release on GitHub, when an earlier run got that far. */
interface OnlineRelease {
  hasBundle: boolean;
  /** Not published: gh makes a draft, uploads the bundle, then publishes, and can stop in between. */
  isDraft: boolean;
}

const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;
const short = (sha: string) => sha.slice(0, 7);
const list = (problems: string[]) => problems.map((problem) => `  - ${problem}`).join("\n");
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export async function main(args: string[], shell: Shell = localShell()): Promise<void> {
  if (args.includes("--help") || args.includes("-h")) return shell.log(`${USAGE}\n\nSee the top of scripts/release.ts for what it does.`);
  const [typed, ...extra] = args.filter((arg) => arg !== "--dry-run");
  if (!typed || typed.startsWith("-") || extra.length) throw new Stop(USAGE);
  const version = typed.replace(/^v/, "");
  if (!isReleaseVersion(version)) throw new Stop(`"${typed}" is not a version: use x.y.z, for example 0.2.0.`);
  const dryRun = args.includes("--dry-run");
  const again = `run the same command again (npm run release -- ${version})`;

  const pushed = checkRepository(shell, version, dryRun);
  const before = folderState(shell);
  const release = pushed ? pushedRelease(shell, version) : newRelease(shell, version);
  const work = mkdtempSync(join(tmpdir(), `one-ai-memory-${version}-`));
  let bundle: Bundle;
  let bundlePath: string;
  let online: OnlineRelease | null = null;
  try {
    bundle = buildBundle({ version, ref: release.commit, cwd: shell.root });
    await verifyBundle(bundle, version);
    bundlePath = join(work, bundle.fileName);
    writeFileSync(bundlePath, bundle.bytes);
    if (pushed && !dryRun) online = await onlineRelease(shell, release.tag, bundle, join(work, "online"));
  } catch (error) {
    // Nothing to look into: the bundle was never shown.
    rmSync(work, { recursive: true, force: true });
    throw new Stop(messageOf(error));
  }

  const entry = versionEntry({ ...release, sha256: bundle.sha256 });
  const { notes, security, manual } = release;
  shell.log(`Notes     ${notes.en.length} in English, ${notes.it.length} in Italian · security fix: ${security ? "yes" : "no"} · manual steps: ${manual ? "yes" : "none"}`);
  shell.log(`Commit    ${short(release.commit)} Release ${version}${pushed ? `, on GitHub already as ${release.tag}` : `, to go on top of ${MAIN}`}`);
  shell.log(`Bundle    ${bundlePath}`);
  shell.log(`          ${kb(bundle.bytes.length)} · ${bundle.files.length} files · ${bundle.manifest.removed.length} removed · read back with the server's reader`);
  shell.log(`sha256    ${bundle.sha256}`);
  shell.log(`\nThe entry for ${ANNOUNCED}:\n${JSON.stringify(entry, null, 2)}\n`);
  if (dryRun) return shell.log("Dry run: nothing was tagged, pushed or published.");

  if (!(await confirm(shell, `${pushed ? "Publish" : `Push ${MAIN} and ${release.tag}, publish`} the GitHub release and announce ${version}? [y/N] `))) return shell.log("Nothing was done.");
  // What the yes was given to is no longer what the folder holds: a note corrected meanwhile, for example.
  if (!pushed && folderState(shell) !== before) throw new Stop(`Nothing was done: this folder has changed meanwhile. Commit what is to be released on ${MAIN}, then ${again}.`);

  if (!pushed) push(shell, release, again);
  try {
    shell.log("\n2/3  Publishing the GitHub release…");
    publish(shell, release, online, bundlePath, releaseBody({ ...release, sha256: bundle.sha256 }), work);
    shell.log(`\n3/3  Announcing it in ${ANNOUNCED}…`);
    announce(shell, version, entry);
  } catch (error) {
    throw new Stop(`${messageOf(error)}\n\n${release.tag} is on GitHub, but its release isn't finished. Fix the cause, then ${again}: it picks up where it stopped.`);
  } finally {
    followGitHub(shell);
  }

  shell.log(`\nReleased ${version}: ${releaseUrl(version)}`);
  shell.log(`GitHub Pages publishes ${ANNOUNCED} in a minute or two; installations notice within 12 hours, or at once with "Check now".`);
}

// ---- git --------------------------------------------------------------------------------

/** The commit a branch or a tag is at. */
const commitOf = (shell: Shell, ref: string): string => runOrThrow(shell, "git", ["rev-parse", `${ref}^{commit}`]);

/** A text file as a commit has it, whatever is being edited in the folder. */
const textAt = (shell: Shell, ref: string, path: string): string => `${runOrThrow(shell, "git", ["show", `${ref}:${path}`])}\n`;

const versionAt = (shell: Shell, ref: string): string => (JSON.parse(textAt(shell, ref, "package.json")) as { version: string }).version;

/** The newest version the installations have heard of. */
const announcedVersion = (shell: Shell): string | null => (JSON.parse(textAt(shell, ONLINE_MAIN, ANNOUNCED)) as { latest: string | null }).latest;

/** The branch this folder is on; empty on none. */
const currentBranch = (shell: Shell): string => shell.run("git", ["symbolic-ref", "--quiet", "--short", "HEAD"]).out;

/** Where the folder is, and what is edited in it. */
const folderState = (shell: Shell): string => [currentBranch(shell), commitOf(shell, "HEAD"), ...changedFiles(shell)].join("\n");

/** A commit on top of `parent` with these files changed. Nothing here moves to it: no branch, no file, not even what is staged. */
function commitApart(shell: Shell, parent: string, files: Record<string, string>, message: string): string {
  const work = mkdtempSync(join(tmpdir(), "one-ai-memory-commit-"));
  const git = (...args: string[]) => runOrThrow(shell, "git", args, { env: { GIT_INDEX_FILE: join(work, "index") } });
  try {
    git("read-tree", parent);
    for (const [path, text] of Object.entries(files)) {
      const file = join(work, "file");
      writeFileSync(file, text);
      git("update-index", "--cacheinfo", `100644,${git("hash-object", "-w", "--no-filters", file)},${path}`);
    }
    return git("commit-tree", git("write-tree"), "-p", parent, "-m", message);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

// ---- checks --------------------------------------------------------------------------------

/** Stops unless this version can be released from here. True when its commit is on GitHub already: a release that stopped after the push. */
function checkRepository(shell: Shell, version: string, dryRun: boolean): boolean {
  const git = (...args: string[]) => shell.run("git", args);
  const tag = `v${version}`;
  const problems: string[] = [];
  const origin = git("remote", "get-url", "origin").out;
  if (!new RegExp(`github\\.com[:/]${REPO}(\\.git)?/?$`, "i").test(origin)) problems.push(`The remote "origin" is not github.com/${REPO} (it is ${origin || "missing"}).`);
  if (!shell.run("gh", ["--version"]).ok) problems.push("The GitHub CLI (gh) is needed: https://cli.github.com");
  else if (!dryRun && !shell.run("gh", ["auth", "status"]).ok) problems.push("Sign in to the GitHub CLI first: gh auth login");
  const fetched = !dryRun && !problems.length;
  if (fetched) runOrThrow(shell, "git", ["fetch", "--tags", "origin", MAIN]);

  const pushed = isAncestor(shell, tag, ONLINE_MAIN) && versionAt(shell, ONLINE_MAIN) === version;
  if (!pushed) {
    const current = versionAt(shell, "HEAD");
    if (!isReleaseVersion(current) || compareVersions(version, current) <= 0) throw new Stop(`${version} must be greater than the current version, ${current}.`);
    if (git("rev-parse", "-q", "--verify", `refs/tags/${tag}`).ok) {
      const onGitHub = fetched && git("ls-remote", "--exit-code", "origin", `refs/tags/${tag}`).ok;
      problems.push(onGitHub ? `The tag ${tag} already exists on GitHub.` : `The tag ${tag} already exists here. If it isn't on GitHub, take it away: git tag -d ${tag}`);
    }
    const branch = currentBranch(shell);
    if (branch !== MAIN) problems.push(`Releases are made from ${MAIN}; this is ${branch ? `the branch ${branch}` : "a detached HEAD"}.`);
    const changes = changedFiles(shell);
    if (changes.length) {
      const shown = changes.slice(0, 8).join(", ") + (changes.length > 8 ? `, and ${changes.length - 8} more` : "");
      const count = changes.length === 1 ? "1 file has" : `${changes.length} files have`;
      problems.push(`${count} uncommitted changes (${shown}).${dryRun ? " The dry run builds from HEAD, without them." : ""}`);
    }
    if (fetched && !isAncestor(shell, ONLINE_MAIN, "HEAD")) problems.push(`${MAIN} is behind GitHub's: git pull first.`);
    // Its steps by hand, if any, would never reach the installations.
    if (isAncestor(shell, `v${current}`, ONLINE_MAIN) && announcedVersion(shell) !== current) problems.push(`v${current} is on GitHub, but its release isn't finished: npm run release -- ${current}`);
  }
  if (problems.length && !dryRun) throw new Stop(`Can't release ${version}:\n${list(problems)}`);

  shell.log(`\nOne AI Memory ${version}${dryRun ? " (dry run)" : ""}${pushed ? ": finishing the release" : ""}\n`);
  for (const problem of problems) shell.log(`  ! ${problem}`);
  if (problems.length) shell.log("  (a real release stops at each of these)\n");
  return pushed;
}

/** Managed files of `ref` that changed since the last release and aren't text (not UTF-8, or with a NUL byte). */
function binaryChanges(version: string, ref: string, cwd: string): string[] {
  const previous = earlierReleaseTags(version, cwd).at(-1);
  const before = new Map(previous ? listTree(previous, cwd).map((entry) => [entry.path, entry.sha]) : []);
  const changed = listTree(ref, cwd).filter((entry) => entry.type === "blob" && isManagedPath(entry.path) && before.get(entry.path) !== entry.sha);
  const blobs = readBlobs(changed.map((entry) => entry.sha), cwd);
  const isText = (bytes: Uint8Array) => isUtf8(bytes) && !bytes.includes(0);
  return changed.filter((entry) => !isText(blobs.get(entry.sha)!)).map((entry) => entry.path);
}

/** Stops at what installations would refuse, before anything is public: the notes, and the files of a commit. */
function checkInstallable(shell: Shell, { version, date, ...notes }: Omit<Release, "tag" | "commit">, ref: string): void {
  const check = checkNotes(notes);
  for (const warning of check.warnings) shell.log(`  ! ${warning}`);
  if (check.problems.length) throw new Stop(`CHANGELOG.md's "## Unreleased" section isn't ready:\n${list(check.problems)}`);

  // docs/version.json with this release, as every installation will read it (the bundle's sha256 comes later).
  addRelease(JSON.parse(textAt(shell, ref, ANNOUNCED)), versionEntry({ ...notes, version, date, sha256: "0".repeat(64) }));
  // One-click updates put back each copy's own values in wrangler.jsonc: its format must allow it.
  const wranglerProblem = checkWranglerFormat(textAt(shell, ref, "wrangler.jsonc"));
  if (wranglerProblem) throw new Stop(`${wranglerProblem}\nOne-click updates would refuse this release: see the "wrangler.jsonc" tests in test/update.test.ts.`);
  const binary = binaryChanges(version, ref, shell.root);
  if (binary.length > MAX_BINARY_CHANGES && !notes.manual) {
    const shown = binary.slice(0, 5).join(", ") + (binary.length > 5 ? ", …" : "");
    throw new Stop(
      `${binary.length} files that aren't text changed since the last release (${shown}): a one-click update uploads at most ${MAX_BINARY_CHANGES}.\n` +
        'Ship fewer, or add a "Manual:" line to CHANGELOG.md that points to "Update by hand" in the README.',
    );
  }
}

/** Reads a bundle back with the server's own reader, before anyone else has to. */
async function verifyBundle({ bytes, sha256 }: Bundle, version: string): Promise<void> {
  if (bytes.length > MAX_BUNDLE_BYTES) throw new Error(`The bundle is ${kb(bytes.length)}: the server refuses bundles over ${kb(MAX_BUNDLE_BYTES)}.`);
  const { files } = await readBundle(bytes, { version, sha256 });
  const pkg = files.find((file) => file.path === "package.json");
  if (!pkg || (JSON.parse(new TextDecoder().decode(pkg.bytes)) as { version: string }).version !== version) {
    throw new Error(`The bundle's package.json is not at ${version}.`);
  }
}

// ---- the release commit -----------------------------------------------------------------------

/** A JSON file's text with a change, written as npm does (2 spaces, final newline): a file written in another way would change in other places too. */
function editJson<T>(shell: Shell, ref: string, path: string, change: (data: T) => void): string {
  const text = textAt(shell, ref, path);
  const data = JSON.parse(text) as T;
  if (versionFileText(data) !== text) throw new Stop(`${path} is not written as this command writes it back (2 spaces, every item of a list on its own line): put it back that way, commit it, then try again.`);
  change(data);
  return versionFileText(data);
}

/** Checks the notes and what installations would refuse, then makes the release commit on top of HEAD. */
function newRelease(shell: Shell, version: string): Release {
  const head = commitOf(shell, "HEAD");
  const changelog = textAt(shell, head, "CHANGELOG.md");
  const notes = { ...readUnreleased(changelog), version, date: isoDate() };
  checkInstallable(shell, notes, head);

  const setVersion = (data: { version: string }) => {
    data.version = version;
  };
  const files = {
    "package.json": editJson(shell, head, "package.json", setVersion),
    "server.json": editJson(shell, head, "server.json", setVersion),
    "package-lock.json": editJson<{ version: string; packages: Record<string, { version: string }> }>(shell, head, "package-lock.json", (lock) => {
      setVersion(lock);
      setVersion(lock.packages[""]!);
    }),
    "CHANGELOG.md": moveUnreleased(changelog, version, notes.date),
  };
  return { ...notes, tag: `v${version}`, commit: commitApart(shell, head, files, `Release ${version}`) };
}

/** A release whose commit is on GitHub, with the notes as they were released. */
function pushedRelease(shell: Shell, version: string): Release {
  const tag = `v${version}`;
  const commit = commitOf(shell, tag);
  return { ...readRelease(textAt(shell, commit, "CHANGELOG.md"), version), version, tag, commit };
}

// ---- publish --------------------------------------------------------------------------------

/** Puts the release commit and its tag on GitHub, both or neither. Without a confirmation the tag goes: the next run sees what GitHub has. */
function push(shell: Shell, { version, tag, commit }: Release, again: string): void {
  shell.log(`\n1/3  Pushing ${MAIN} and ${tag}…`);
  const git = (...args: string[]) => shell.run("git", args, { stdio: "inherit" }).ok;
  if (!git("tag", "-a", tag, "-m", `One AI Memory ${version}`, commit)) throw new Stop(`Nothing was pushed: the tag ${tag} couldn't be made. Fix the cause (git's message is above), then ${again}.`);
  if (git("push", "--atomic", "origin", `${commit}:refs/heads/${MAIN}`, `refs/tags/${tag}`)) return;
  runOrThrow(shell, "git", ["tag", "-d", tag]);
  throw new Stop(`GitHub hasn't confirmed the push. Fix the cause (git's message is above; if GitHub's ${MAIN} has moved, git pull), then ${again}.`);
}

/** The GitHub release of a tag, or null. A bundle online that isn't, byte for byte, the one just built from the tag stops here. */
async function onlineRelease(shell: Shell, tag: string, bundle: Bundle, folder: string): Promise<OnlineRelease | null> {
  const view = shell.run("gh", ["release", "view", tag, "-R", REPO, "--json", "assets,isDraft"]);
  if (!view.ok) {
    if (/release not found/i.test(view.err)) return null;
    throw new Stop(`Can't tell whether ${tag} is released on GitHub already:\n${view.err}`);
  }
  const { assets, isDraft } = JSON.parse(view.out) as { assets: Array<{ name: string }>; isDraft: boolean };
  if (!assets.some((asset) => asset.name === bundle.fileName)) return { hasBundle: false, isDraft };
  runOrThrow(shell, "gh", ["release", "download", tag, "-R", REPO, "-p", bundle.fileName, "-D", folder]);
  const sha256 = await sha256Hex(readFileSync(join(folder, bundle.fileName)));
  if (sha256 !== bundle.sha256) {
    throw new Stop(
      `The bundle on the GitHub release (sha256 ${short(sha256)}…) is not the one built from ${tag} (${short(bundle.sha256)}…).\n` +
        `Delete it (gh release delete-asset ${tag} ${bundle.fileName} -R ${REPO}), then run the same command again: it uploads the right one.`,
    );
  }
  return { hasBundle: true, isDraft };
}

/** Publishes the GitHub release with its bundle, from where an earlier run left it. */
function publish(shell: Shell, { version, tag }: Release, online: OnlineRelease | null, bundlePath: string, body: string, work: string): void {
  const gh = (...args: string[]) => void runOrThrow(shell, "gh", ["release", ...args], { stdio: "inherit" });
  if (!online) {
    const notesPath = join(work, "notes.md");
    writeFileSync(notesPath, body);
    return gh("create", tag, bundlePath, "-R", REPO, "--verify-tag", "--title", `One AI Memory ${version}`, "--notes-file", notesPath);
  }
  if (online.hasBundle && !online.isDraft) return shell.log("     Already published.");
  if (!online.hasBundle) gh("upload", tag, bundlePath, "-R", REPO);
  if (online.isDraft) gh("edit", tag, "-R", REPO, "--draft=false");
}

/** Adds the release to docs/version.json, on top of what GitHub's main has: from here on, installations hear of it. */
function announce(shell: Shell, version: string, entry: ReturnType<typeof versionEntry>): void {
  const before = textAt(shell, ONLINE_MAIN, ANNOUNCED);
  const after = versionFileText(addRelease(JSON.parse(before), entry));
  if (after === before) return shell.log("     Already announced.");
  const commit = commitApart(shell, ONLINE_MAIN, { [ANNOUNCED]: after }, `Announce ${version}`);
  runOrThrow(shell, "git", ["push", "origin", `${commit}:refs/heads/${MAIN}`], { stdio: "inherit" });
}

/** Moves main here to GitHub's, only ever forward. What was done here meanwhile may be in the way: then it stays as it is. */
function followGitHub(shell: Shell): void {
  const move = currentBranch(shell) === MAIN ? ["merge", "--ff-only", "--quiet", ONLINE_MAIN] : ["fetch", "--quiet", ".", `refs/remotes/${ONLINE_MAIN}:refs/heads/${MAIN}`];
  if (!shell.run("git", move).ok) shell.log(`\n  ! ${MAIN} here has not followed GitHub's: git pull, when you are on it.`);
}
