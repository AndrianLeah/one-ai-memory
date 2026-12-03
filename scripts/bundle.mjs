// The update bundle: what a running One AI Memory downloads to update a copy of
// the project on GitHub with one click (src/update.ts), published as a GitHub
// Release asset by scripts/release.mjs.
//
// A gzipped POSIX tar (ustar, with pax headers for long or non-ASCII paths) with
// no top-level folder: first "one-ai-memory-release.json", the manifest
//
//   { "schema": 1, "version": "0.2.0",
//     "files": { "<path>": { "sha": "<git blob sha1>", "mode": "100644" | "100755" } },
//     "removed": ["<managed paths of an earlier release that are gone now>"] }
//
// then every managed file of a git ref at its repository path. Managed means
// every tracked file except docs/, design/ and .github/, which a copy keeps as
// they are. The bundle is built from git objects (git ls-tree, git cat-file),
// never from the working tree: files keep the exact bytes git stores, whatever
// the line-ending settings or the local edits.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";

export const MANIFEST_PATH = "one-ai-memory-release.json";
export const MANIFEST_SCHEMA = 1;
/** Never part of an update: the website, the design sources, GitHub's settings and workflows (top-level folders). */
export const UNMANAGED_FOLDERS = ["docs", "design", ".github"];

const FILE_MODES = new Set(["100644", "100755"]);
const BLOCK = 512;
const RECORD = 20 * BLOCK; // what tar and git archive pad an archive to

/**
 * Whether a release manages (adds, replaces, removes) this repository path. Like the
 * server, looks at the first segment whatever its case: a file named "docs" is not
 * managed either.
 */
export function isManaged(path) {
  return path !== MANIFEST_PATH && !UNMANAGED_FOLDERS.includes(path.split("/")[0].toLowerCase());
}

/** The paths the server accepts in a bundle (src/update.ts): relative, no ".", ".." or ".git" segment. */
export function isSafePath(path) {
  if (!path || path.length > 400 || path.startsWith("/") || path.includes("\\") || /[\x00-\x1f\x7f]/.test(path)) return false;
  return path.split("/").every((segment) => segment !== "" && segment !== "." && segment !== ".." && segment.toLowerCase() !== ".git");
}

export const bundleFileName = (version) => `one-ai-memory-${version}.tar.gz`;

// ---- versions -------------------------------------------------------------------

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

/** [major, minor, patch] for "x.y.z", or null for anything else. */
export function parseVersion(text) {
  const match = SEMVER.exec(String(text));
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

/** Negative when a < b, 0 when equal, positive when a > b. Both must be x.y.z. */
export function compareVersions(a, b) {
  const left = parseVersion(a);
  const right = parseVersion(b);
  if (!left || !right) throw new Error(`Not a version (x.y.z): ${left ? b : a}`);
  for (let i = 0; i < 3; i++) if (left[i] !== right[i]) return left[i] - right[i];
  return 0;
}

// ---- git --------------------------------------------------------------------------

function git(args, { cwd, input } = {}) {
  const result = spawnSync("git", args, { cwd, input, maxBuffer: 1 << 30, windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr.toString("utf8").trim()}`);
  }
  return result.stdout;
}

/** Every entry of a commit's tree: [{ path, mode, type, sha }], paths from the repository root. */
export function listTree(ref, { cwd } = {}) {
  const out = git(["ls-tree", "-r", "-z", "--full-tree", ref], { cwd }).toString("utf8");
  return out
    .split("\0")
    .filter(Boolean)
    .map((record) => {
      const tab = record.indexOf("\t");
      const [mode, type, sha] = record.slice(0, tab).split(" ");
      return { path: record.slice(tab + 1), mode, type, sha };
    });
}

/** The bytes of many blobs in one `git cat-file --batch`: Map<sha, Buffer>. */
export function readBlobs(shas, { cwd } = {}) {
  const wanted = [...new Set(shas)];
  const blobs = new Map();
  if (wanted.length === 0) return blobs;
  const out = git(["cat-file", "--batch"], { cwd, input: `${wanted.join("\n")}\n` });
  let pos = 0;
  for (const sha of wanted) {
    const eol = out.indexOf(0x0a, pos);
    const header = out.subarray(pos, eol).toString("utf8").split(" ");
    if (header[0] !== sha || header[1] !== "blob") throw new Error(`git cat-file: ${header.join(" ")}`);
    const size = Number(header[2]);
    blobs.set(sha, out.subarray(eol + 1, eol + 1 + size));
    pos = eol + 1 + size + 1; // the content is followed by a newline
  }
  return blobs;
}

/** The commit time of a ref, in seconds: the bundle's file dates, so a rebuild gives the same bytes. */
export function commitTime(ref, { cwd } = {}) {
  return Number(git(["log", "-1", "--format=%ct", ref], { cwd }).toString("utf8").trim());
}

/** The release tags (v<x.y.z>) older than a version, oldest first. */
export function earlierReleaseTags(version, { cwd } = {}) {
  return git(["tag", "--list", "v*"], { cwd })
    .toString("utf8")
    .split(/\r?\n/)
    .filter((tag) => parseVersion(tag.slice(1)) && compareVersions(tag.slice(1), version) < 0)
    .sort((a, b) => compareVersions(a.slice(1), b.slice(1)));
}

/**
 * Every path deleted by a commit reachable from a ref (renames count as a deletion and an
 * addition). Copies made by the Deploy button come from any commit of main, not only from
 * release tags: a file added and dropped between two tags may be in one of them.
 */
export function deletedPaths(ref, { cwd } = {}) {
  const out = git(["log", "--format=", "--name-only", "--diff-filter=D", "--no-renames", "-z", ref], { cwd }).toString("utf8");
  return [...new Set(out.split("\0").map((path) => path.replace(/^\n+/, "")).filter(Boolean))];
}

/** Git's object id for a file's bytes: sha1("blob <length>\0" + bytes). */
export function gitBlobSha(bytes) {
  return createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}

// ---- the pieces of a bundle (pure) ---------------------------------------------

const byPath = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The managed paths of earlier releases that the new one no longer has, sorted.
 * Cumulative: a file dropped two releases ago is still listed, so a copy that
 * skipped releases loses it too.
 */
export function removedPaths(currentPaths, earlierPathLists) {
  const now = new Set(currentPaths);
  const gone = new Set();
  for (const list of earlierPathLists) {
    for (const path of list) if (isManaged(path) && !now.has(path)) gone.add(path);
  }
  return [...gone].sort(byPath);
}

/** The manifest for files [{ path, sha, mode }], with paths in a stable order. */
export function releaseManifest(version, files, removed) {
  const sorted = [...files].sort((a, b) => byPath(a.path, b.path));
  return {
    schema: MANIFEST_SCHEMA,
    version,
    files: Object.fromEntries(sorted.map((file) => [file.path, { sha: file.sha, mode: file.mode }])),
    removed: [...removed].sort(byPath),
  };
}

function octal(value, digits) {
  if (!Number.isSafeInteger(value) || value < 0 || value >= 8 ** digits) throw new Error(`Value out of range for tar: ${value}`);
  return `${value.toString(8).padStart(digits, "0")}\0`;
}

function tarHeader(name, size, { mode, mtime, type }) {
  const header = Buffer.alloc(BLOCK);
  header.write(name, 0, 100, "utf8");
  header.write(octal(mode, 7), 100, "ascii");
  header.write(octal(0, 7), 108, "ascii"); // uid
  header.write(octal(0, 7), 116, "ascii"); // gid
  header.write(octal(size, 11), 124, "ascii");
  header.write(octal(mtime, 11), 136, "ascii");
  header.fill(0x20, 148, 156); // the checksum counts its own field as spaces
  header.write(type, 156, "ascii");
  header.write("ustar\0", 257, "ascii");
  header.write("00", 263, "ascii");
  let sum = 0;
  for (const byte of header) sum += byte;
  header.write(`${sum.toString(8).padStart(6, "0")}\0 `, 148, "ascii");
  return header;
}

/** A pax record is "<length> <key>=<value>\n", where the length counts its own digits too. */
function paxRecord(key, value) {
  const rest = Buffer.byteLength(` ${key}=${value}\n`);
  let length = rest + String(rest).length;
  if (String(length).length !== String(rest).length) length = rest + String(length).length;
  return Buffer.from(`${length} ${key}=${value}\n`, "utf8");
}

const padding = (size) => Buffer.alloc((BLOCK - (size % BLOCK)) % BLOCK);

/** A POSIX tar of files [{ path, bytes, mode: "100644" | "100755" }], in the order given, no folders. */
export function createTar(files, { mtime = 0 } = {}) {
  const parts = [];
  for (const file of files) {
    const mode = file.mode === "100755" ? 0o755 : 0o644;
    let name = file.path;
    if (Buffer.byteLength(name) > 100 || /[^\x20-\x7e]/.test(name)) {
      // Long or non-ASCII path: a pax header carries it; the ustar name is only a fallback.
      const record = paxRecord("path", file.path);
      name = name.replace(/[^\x20-\x7e]/g, "_").slice(-100);
      parts.push(tarHeader(`PaxHeaders/${name}`.slice(0, 100), record.length, { mode: 0o644, mtime, type: "x" }));
      parts.push(record, padding(record.length));
    }
    parts.push(tarHeader(name, file.bytes.length, { mode, mtime, type: "0" }));
    parts.push(Buffer.from(file.bytes.buffer, file.bytes.byteOffset, file.bytes.byteLength), padding(file.bytes.length));
  }
  const body = Buffer.concat(parts);
  const end = 2 * BLOCK; // two zero blocks close the archive
  const total = Math.ceil((body.length + end) / RECORD) * RECORD;
  return Buffer.concat([body, Buffer.alloc(total - body.length)]);
}

/** Gzip with a fixed header (no file name, no date, OS "unknown"): same input, same bytes. */
export function gzip(bytes) {
  const out = gzipSync(bytes, { level: 9 });
  out[9] = 0xff;
  return out;
}

// ---- the bundle ---------------------------------------------------------------------

/**
 * Builds the update bundle of a git ref.
 *
 * @param {object} options
 * @param {string} options.version The release's version, x.y.z (the manifest's "version").
 * @param {string} [options.ref] The commit or tag to build from (default HEAD).
 * @param {string} [options.cwd] The repository (default the current folder).
 * @param {string[]} [options.earlierRefs] Earlier releases, for "removed" (default: the v<x.y.z> tags older than version).
 * @param {Record<string, Uint8Array>} [options.overrides] Files to use instead of the ref's (a dry-run release's version bump, not committed).
 * @param {boolean} [options.history] Also remove the managed paths deleted anywhere in the ref's history (default true).
 * @returns {{ bytes: Buffer, sha256: string, fileName: string, manifest: object, files: Array<{ path: string, mode: string, sha: string, bytes: Uint8Array }> }}
 */
export function buildBundle({ version, ref = "HEAD", cwd = process.cwd(), earlierRefs, overrides = {}, history = true }) {
  if (!parseVersion(version)) throw new Error(`Not a version (x.y.z): ${version}`);
  const tree = listTree(ref, { cwd });
  if (tree.some((entry) => entry.path === MANIFEST_PATH)) throw new Error(`${MANIFEST_PATH} can't be a file of the repository.`);

  const managed = tree.filter((entry) => isManaged(entry.path));
  for (const entry of managed) {
    if (!isSafePath(entry.path)) throw new Error(`${JSON.stringify(entry.path)}: the server would refuse this path in an update.`);
    if (entry.type !== "blob" || !FILE_MODES.has(entry.mode)) {
      throw new Error(`${entry.path}: only regular files can be part of an update (this is a ${entry.type} with mode ${entry.mode}).`);
    }
  }
  const blobs = readBlobs(
    managed.filter((entry) => !(entry.path in overrides)).map((entry) => entry.sha),
    { cwd },
  );
  const files = managed.map((entry) => {
    const override = overrides[entry.path];
    if (!override) return { path: entry.path, mode: entry.mode, sha: entry.sha, bytes: blobs.get(entry.sha) };
    return { path: entry.path, mode: entry.mode, sha: gitBlobSha(override), bytes: override };
  });
  for (const [path, bytes] of Object.entries(overrides)) {
    if (!tree.some((entry) => entry.path === path)) {
      if (!isManaged(path) || !isSafePath(path)) throw new Error(`${path} is not a managed file.`);
      files.push({ path, mode: "100644", sha: gitBlobSha(bytes), bytes });
    }
  }
  files.sort((a, b) => byPath(a.path, b.path));

  const earlier = (earlierRefs ?? earlierReleaseTags(version, { cwd })).map((tag) => listTree(tag, { cwd }).map((entry) => entry.path));
  if (history) earlier.push(deletedPaths(ref, { cwd }));
  const manifest = releaseManifest(version, files, removedPaths(files.map((file) => file.path), earlier));
  const manifestBytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  const tar = createTar([{ path: MANIFEST_PATH, bytes: manifestBytes, mode: "100644" }, ...files], { mtime: commitTime(ref, { cwd }) });
  const bytes = gzip(tar);
  return {
    bytes,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    fileName: bundleFileName(version),
    manifest,
    files,
  };
}
