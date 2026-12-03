#!/usr/bin/env node
// Publishes a new version of One AI Memory. For the maintainer, on main with a
// clean working tree:
//
//   npm run release -- 0.2.0             asks before pushing or publishing anything
//   npm run release -- 0.2.0 --dry-run   everything locally: no commit, tag, push or release
//
// 1. Takes the notes from CHANGELOG.md's "## Unreleased" section (see
//    scripts/changelog.mjs for the format).
// 2. Bumps package.json and package-lock.json, moves the notes under
//    "## <version> - <date>", commits "Release <version>" and tags v<version>.
// 3. Builds the update bundle from the tag (scripts/bundle.mjs) and reads it
//    back with the Worker's own tar reader.
//
// Before committing anything it checks what the installations will refuse:
// docs/version.json with the new entry (with the server's own parser), the
// format of wrangler.jsonc that one-click updates rely on, and the number of
// files that aren't text changed since the last release (at most 30 without a
// "Manual:" line).
// 4. After a yes: pushes main and the tag, creates the GitHub release with the
//    notes and the bundle, adds the release to docs/version.json (what every
//    installation checks), commits "Announce <version>" and pushes it.
//
// Answer no and the release commit and tag are undone. If something fails after
// the tag, run the same command again: it picks up where it stopped.
//
// Needs Node 22.18 or newer, git, and the GitHub CLI (gh) signed in.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { buildBundle, compareVersions, earlierReleaseTags, isManaged, listTree, MANIFEST_PATH, parseVersion, readBlobs } from "./bundle.mjs";
import { addRelease, checkNotes, isoDate, moveUnreleased, readNotes, releaseBody, REPO, versionEntry, versionFileProblems } from "./changelog.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const MAIN = "main";

function fail(message) {
  console.error(`\n${message}`);
  process.exit(1);
}

function run(command, args, { input, inherit = false, allowFail = false } = {}) {
  const result = spawnSync(command, args, {
    cwd: ROOT,
    input,
    encoding: "utf8",
    maxBuffer: 1 << 30,
    stdio: inherit ? ["inherit", "inherit", "inherit"] : undefined,
    windowsHide: true,
  });
  if (result.error) {
    if (allowFail) return { ok: false, out: "", err: String(result.error.message) };
    throw result.error;
  }
  const outcome = { ok: result.status === 0, out: (result.stdout ?? "").trim(), err: (result.stderr ?? "").trim() };
  if (!outcome.ok && !allowFail) throw new Error(`${command} ${args.join(" ")} failed${outcome.err ? `:\n${outcome.err}` : "."}`);
  return outcome;
}
const git = (args, options) => run("git", args, options);

function readText(path) {
  const raw = readFileSync(join(ROOT, path), "utf8");
  return { text: raw.replace(/\r\n/g, "\n"), crlf: raw.includes("\r\n") };
}
function writeText(path, text, crlf) {
  writeFileSync(join(ROOT, path), crlf ? text.replace(/\n/g, "\r\n") : text);
}

/** Changes a JSON file written the way npm writes it (2 spaces, final newline), keeping it that way. */
function editJson(path, text, change) {
  const data = JSON.parse(text);
  if (`${JSON.stringify(data, null, 2)}\n` !== text) throw new Error(`${path} is not formatted the way npm writes it (2 spaces): run npm install, then try again.`);
  change(data);
  return `${JSON.stringify(data, null, 2)}\n`;
}

function bumped(version, files) {
  return {
    "package.json": editJson("package.json", files["package.json"], (pkg) => {
      pkg.version = version;
    }),
    "package-lock.json": editJson("package-lock.json", files["package-lock.json"], (lock) => {
      lock.version = version;
      if (lock.packages?.[""]) lock.packages[""].version = version;
    }),
  };
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;
const short = (sha) => sha.slice(0, 7);

/** What a one-click update can upload (src/update.ts): files that aren't text each take one request. */
const MAX_BINARY_CHANGES = 30;

/** Managed files of HEAD that changed since the last release and aren't text (not UTF-8, or with a NUL byte). */
function binaryChanges(version) {
  const previous = earlierReleaseTags(version, { cwd: ROOT }).at(-1);
  const before = new Map(previous ? listTree(previous, { cwd: ROOT }).map((entry) => [entry.path, entry.sha]) : []);
  const changed = listTree("HEAD", { cwd: ROOT }).filter((entry) => entry.type === "blob" && isManaged(entry.path) && before.get(entry.path) !== entry.sha);
  const blobs = readBlobs(
    changed.map((entry) => entry.sha),
    { cwd: ROOT },
  );
  const decoder = new TextDecoder("utf-8", { fatal: true });
  return changed
    .filter((entry) => {
      try {
        return decoder.decode(blobs.get(entry.sha)).includes("\0");
      } catch {
        return true;
      }
    })
    .map((entry) => entry.path);
}

// ---- arguments and checks ------------------------------------------------------------

const args = process.argv.slice(2);
if (args.includes("--help") || args.includes("-h")) {
  console.log("Usage: npm run release -- <version> [--dry-run]\n\nSee the top of scripts/release.mjs for what it does.");
  process.exit(0);
}
const dryRun = args.includes("--dry-run");
const unknown = args.filter((arg) => arg.startsWith("-") && arg !== "--dry-run");
const positional = args.filter((arg) => !arg.startsWith("-"));
if (unknown.length || positional.length !== 1) fail("Usage: npm run release -- <version> [--dry-run]");
const version = positional[0].replace(/^v/, "");
const tag = `v${version}`;

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 18)) fail(`Node 22.18 or newer is needed (you have ${process.versions.node}).`);
if (!parseVersion(version)) fail(`"${positional[0]}" is not a version: use x.y.z, for example 0.2.0.`);

const current = JSON.parse(readText("package.json").text).version;
const tagExists = git(["rev-parse", "-q", "--verify", `refs/tags/${tag}`], { allowFail: true }).ok;
// The same version again, already tagged: finish a release that stopped after the tag.
const resume = version === current && tagExists;
if (!resume) {
  if (!parseVersion(current) || compareVersions(version, current) <= 0) fail(`${version} must be greater than the current version, ${current}.`);
  if (tagExists) fail(`The tag ${tag} already exists.`);
}

const warnings = [];
const problems = [];
const blocker = (message) => (dryRun ? warnings : problems).push(message);

const branch = git(["symbolic-ref", "--quiet", "--short", "HEAD"], { allowFail: true }).out;
if (branch !== MAIN) blocker(`Releases are made from ${MAIN}; this is ${branch ? `the branch ${branch}` : "a detached HEAD"}.`);
const changes = git(["diff", "HEAD", "--name-only"]).out.split("\n").filter(Boolean);
if (changes.length) {
  const shown = changes.slice(0, 8).join(", ") + (changes.length > 8 ? `, and ${changes.length - 8} more` : "");
  const count = changes.length === 1 ? "1 file has" : `${changes.length} files have`;
  blocker(`${count} uncommitted changes (${shown}).${dryRun ? " The dry run builds from HEAD, without them." : ""}`);
}
const origin = git(["remote", "get-url", "origin"], { allowFail: true }).out;
if (!new RegExp(`github\\.com[:/]${REPO}(\\.git)?/?$`, "i").test(origin)) blocker(`The remote "origin" is not github.com/${REPO} (it is ${origin || "missing"}).`);
if (!run("gh", ["--version"], { allowFail: true }).ok) blocker("The GitHub CLI (gh) is needed: https://cli.github.com");
else if (!dryRun && !run("gh", ["auth", "status"], { allowFail: true }).ok) blocker("Sign in to the GitHub CLI first: gh auth login");

if (!dryRun && !problems.length) {
  // Up to date with GitHub, and the tag not taken there.
  git(["fetch", "--tags", "origin", MAIN]);
  if (!git(["merge-base", "--is-ancestor", `origin/${MAIN}`, "HEAD"], { allowFail: true }).ok) {
    problems.push(`${MAIN} is behind origin/${MAIN}: pull first.`);
  }
  if (!resume && git(["rev-parse", "-q", "--verify", `refs/tags/${tag}`], { allowFail: true }).ok) problems.push(`The tag ${tag} already exists on GitHub.`);
}
if (problems.length) fail(`Can't release ${version}:\n${problems.map((p) => `  - ${p}`).join("\n")}`);

// The server's own checks (src/version.ts, src/update.ts), run here before anything is committed.
const { parseManifest } = await import("../src/version.ts");
const { checkWranglerFormat } = await import("../src/update.ts");

// ---- notes, version bump, commit and tag ------------------------------------------------

console.log(`\nOne AI Memory ${version}${dryRun ? " (dry run)" : ""}${resume ? ": finishing the release" : ""}\n`);
for (const warning of warnings) console.log(`  ! ${warning.replace(/\n/g, "\n  ")}`);
if (warnings.length) console.log("  (a real release stops at each of these)\n");

let notes;
let date;
let ref;
let commitNote;
let overrides = {};
let undo = null;

if (resume) {
  // The notes as released: from the tag's CHANGELOG.md.
  ({ date, ...notes } = readNotes(git(["show", `${tag}:CHANGELOG.md`]).out, version));
  ref = tag;
  commitNote = `${short(git(["rev-parse", `${tag}^{commit}`]).out)} (already tagged ${tag})`;
} else {
  const changelog = readText("CHANGELOG.md");
  notes = readNotes(changelog.text);
  const check = checkNotes(notes);
  for (const warning of check.warnings) console.log(`  ! ${warning}`);
  if (check.problems.length) fail(`CHANGELOG.md's "## Unreleased" section isn't ready:\n${check.problems.map((p) => `  - ${p}`).join("\n")}`);
  date = isoDate();

  // docs/version.json with this release, as every installation will read it (the bundle's sha256 comes later).
  try {
    const announced = JSON.parse(readText("docs/version.json").text);
    parseManifest(addRelease(announced, versionEntry({ version, date, sha256: "0".repeat(64), notes: notes.notes, security: notes.security, manual: notes.manual })));
  } catch (error) {
    fail(`docs/version.json would be refused by every installation: ${error.message}`);
  }
  // One-click updates put back each copy's own values in wrangler.jsonc: its format must allow it.
  const wranglerProblem = checkWranglerFormat(git(["show", "HEAD:wrangler.jsonc"]).out);
  if (wranglerProblem) fail(`${wranglerProblem}\nOne-click updates would refuse this release: see the "wrangler.jsonc" tests in test/update.test.ts.`);
  const binary = binaryChanges(version);
  if (binary.length > MAX_BINARY_CHANGES && !notes.manual) {
    const shown = binary.slice(0, 5).join(", ") + (binary.length > 5 ? ", …" : "");
    fail(
      `${binary.length} files that aren't text changed since the last release (${shown}): a one-click update uploads at most ${MAX_BINARY_CHANGES}.\n` +
        'Ship fewer, or add a "Manual:" line to CHANGELOG.md that points to "Update by hand" in the README.',
    );
  }

  const pkg = readText("package.json");
  const lock = readText("package-lock.json");
  const next = {
    ...bumped(version, { "package.json": pkg.text, "package-lock.json": lock.text }),
    "CHANGELOG.md": moveUnreleased(changelog.text, version, date),
  };

  if (dryRun) {
    // Nothing is written: the bundle comes from HEAD with these three files replaced.
    ref = "HEAD";
    overrides = Object.fromEntries(Object.entries(next).map(([path, text]) => [path, Buffer.from(text, "utf8")]));
    commitNote = `not made (dry run): HEAD ${short(git(["rev-parse", "HEAD"]).out)} with ${Object.keys(next).join(", ")} changed`;
  } else {
    writeText("package.json", next["package.json"], pkg.crlf);
    writeText("package-lock.json", next["package-lock.json"], lock.crlf);
    writeText("CHANGELOG.md", next["CHANGELOG.md"], changelog.crlf);
    git(["add", "--", "package.json", "package-lock.json", "CHANGELOG.md"]);
    git(["commit", "--quiet", "-m", `Release ${version}`], { inherit: true });
    git(["tag", "-a", tag, "-m", `One AI Memory ${version}`], { inherit: true });
    ref = tag;
    commitNote = `${short(git(["rev-parse", "HEAD"]).out)} Release ${version}, tagged ${tag}`;
    undo = () => {
      git(["tag", "-d", tag]);
      git(["reset", "--quiet", "--keep", "HEAD~1"]);
    };
  }
}

// ---- the bundle --------------------------------------------------------------------------

const { parseTar } = await import("../src/tar.ts");

// What the server accepts (src/update.ts).
const MAX_BUNDLE_BYTES = 20 * 1024 * 1024;
const MAX_FILES = 5000;

/** Reads a bundle back the way the Worker will, and checks it against its manifest. */
function verifyBundle(bytes) {
  if (bytes.length > MAX_BUNDLE_BYTES) throw new Error(`The bundle is ${kb(bytes.length)}: the server refuses bundles over 20 MB.`);
  const entries = parseTar(new Uint8Array(gunzipSync(bytes)));
  if (entries.length - 1 > MAX_FILES) throw new Error(`The bundle has ${entries.length - 1} files: the server refuses more than ${MAX_FILES}.`);
  if (entries[0]?.path !== MANIFEST_PATH) throw new Error(`The bundle doesn't start with ${MANIFEST_PATH}.`);
  const manifest = JSON.parse(new TextDecoder().decode(entries[0].bytes));
  const paths = Object.keys(manifest.files);
  if (manifest.version !== version) throw new Error(`The bundle is for ${manifest.version}, not ${version}.`);
  const inTar = entries.slice(1).map((entry) => entry.path);
  if (new Set(inTar).size !== inTar.length || inTar.length !== paths.length || new Set([...inTar, ...paths]).size !== paths.length) {
    throw new Error("The bundle's files don't match its manifest.");
  }
  const pkg = entries.find((entry) => entry.path === "package.json");
  if (!pkg || JSON.parse(new TextDecoder().decode(pkg.bytes)).version !== version) throw new Error(`The bundle's package.json is not at ${version}.`);
  return manifest;
}

let bundle;
let bundlePath;
let released = null; // the GitHub release, when it exists already (resume)
const work = mkdtempSync(join(tmpdir(), `one-ai-memory-${version}-`));
try {
  bundle = buildBundle({ version, ref, cwd: ROOT, overrides });
  verifyBundle(bundle.bytes);
  bundlePath = join(work, bundle.fileName);
  writeFileSync(bundlePath, bundle.bytes);

  if (resume) {
    const view = run("gh", ["release", "view", tag, "-R", REPO, "--json", "url,assets"], { allowFail: true });
    if (view.ok) {
      released = JSON.parse(view.out);
      if (released.assets.some((asset) => asset.name === bundle.fileName)) {
        // Announce the bundle that is online only if it is, byte for byte, the one just built from the tag.
        const online = join(work, "online");
        run("gh", ["release", "download", tag, "-R", REPO, "-p", bundle.fileName, "-D", online]);
        const sha256 = createHash("sha256").update(readFileSync(join(online, bundle.fileName))).digest("hex");
        if (sha256 !== bundle.sha256) {
          fail(
            `The bundle on the GitHub release (sha256 ${short(sha256)}…) is not the one built from ${tag} (${short(bundle.sha256)}…).\n` +
              `Delete it (gh release delete-asset ${tag} ${bundle.fileName} -R ${REPO}), then run the same command again: it uploads the right one.`,
          );
        }
        released.hasBundle = true;
      }
    }
  }
} catch (error) {
  if (!undo) throw error;
  undo();
  fail(`${error.message}\n\nThe release commit and the tag ${tag} are undone.`);
}

const entry = versionEntry({ version, date, sha256: bundle.sha256, notes: notes.notes, security: notes.security, manual: notes.manual });

console.log(`Notes     ${notes.notes.en.length} in English, ${notes.notes.it.length} in Italian · security fix: ${notes.security ? "yes" : "no"} · manual steps: ${notes.manual ? "yes" : "none"}`);
console.log(`Commit    ${commitNote}`);
console.log(`Bundle    ${bundlePath}`);
console.log(`          ${kb(bundle.bytes.length)} · ${Object.keys(bundle.manifest.files).length} files · ${bundle.manifest.removed.length} removed · read back with src/tar.ts`);
console.log(`sha256    ${bundle.sha256}`);
console.log(`\nThe entry for docs/version.json:\n${JSON.stringify(entry, null, 2)}\n`);

if (dryRun) {
  console.log("Dry run: nothing was committed, tagged, pushed or published.");
  process.exit(0);
}

// ---- publish --------------------------------------------------------------------------

/** Asks a question; no terminal to answer (input closed) counts as no. */
async function ask(question) {
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    return await new Promise((resolve) => {
      rl.once("close", () => resolve(""));
      rl.question(question).then(resolve, () => resolve(""));
    });
  } finally {
    rl.close();
  }
}

const answer = (await ask(`Push ${MAIN} and ${tag}, publish the GitHub release and announce ${version}? [y/N] `)).trim().toLowerCase();
if (answer !== "y" && answer !== "yes") {
  if (undo) {
    undo();
    console.log(`Nothing was pushed. The release commit and the tag ${tag} are undone.`);
  } else {
    console.log("Nothing was done.");
  }
  process.exit(0);
}

const step = (text) => console.log(`\n${text}`);
try {
  step(`1/3  Pushing ${MAIN} and ${tag}…`);
  git(["push", "--atomic", "origin", MAIN, tag], { inherit: true });

  step("2/3  Publishing the GitHub release…");
  if (!released) {
    const notesPath = join(work, "notes.md");
    writeFileSync(notesPath, releaseBody({ version, ...notes, sha256: bundle.sha256 }));
    run("gh", ["release", "create", tag, bundlePath, "-R", REPO, "--verify-tag", "--title", `One AI Memory ${version}`, "--notes-file", notesPath], { inherit: true });
  } else if (!released.hasBundle) {
    run("gh", ["release", "upload", tag, bundlePath, "-R", REPO], { inherit: true });
  } else {
    console.log("     Already published.");
  }

  step("3/3  Announcing it in docs/version.json…");
  const file = readText("docs/version.json");
  const data = JSON.parse(file.text);
  const updated = addRelease(data, entry);
  const problems = versionFileProblems(updated);
  if (problems.length) throw new Error(`docs/version.json would be invalid: ${problems.join(" ")}`);
  // Exactly what every installation runs on it: one refusal and no installation sees any update.
  try {
    parseManifest(updated);
  } catch (error) {
    throw new Error(`docs/version.json would be refused by every installation: ${error.message}`);
  }
  const text = `${JSON.stringify(updated, null, 2)}\n`;
  if (text === file.text) {
    console.log("     Already announced.");
  } else {
    writeText("docs/version.json", text, file.crlf);
    git(["add", "--", "docs/version.json"]);
    git(["commit", "--quiet", "-m", `Announce ${version}`], { inherit: true });
    git(["push", "origin", MAIN], { inherit: true });
  }
} catch (error) {
  console.error(`\n${error.message}\n\nFix the cause, then run the same command again (npm run release -- ${version}): it picks up where it stopped.`);
  process.exit(1);
}

const url = released?.url ?? `https://github.com/${REPO}/releases/tag/${tag}`;
console.log(`\nReleased ${version}: ${url}`);
console.log("GitHub Pages publishes docs/version.json in a minute or two; installations notice within 12 hours, or at once with \"Check now\".");
