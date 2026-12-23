// The update bundle: what a running One AI Memory downloads to update a copy of
// the project on GitHub with one click (src/update/), published as a GitHub
// Release asset by scripts/release.ts.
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
// they are (the rules are in src/release-format.ts, shared with the server). The
// bundle is built from git objects (git ls-tree, git cat-file), never from the
// working tree: files keep the exact bytes git stores, whatever the line-ending
// settings or the local edits.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { compareVersions, isManagedPath, isReleaseVersion, isSafePath, RELEASE_FILE } from "../src/release-format.ts";

/** An entry of a commit's tree, its path from the repository's root. */
export interface TreeEntry {
  path: string;
  mode: string;
  type: string;
  sha: string;
}

/** A file as a tar takes it: "100755" is executable, any other mode is a plain file. */
export interface TarFile {
  path: string;
  mode: string;
  bytes: Uint8Array;
}

export interface BundleFile extends TarFile {
  sha: string;
}

/** The bundle's first file, one-ai-memory-release.json. */
export interface ReleaseManifest {
  schema: 1;
  version: string;
  files: Record<string, { sha: string; mode: string }>;
  removed: string[];
}

export interface Bundle {
  bytes: Buffer;
  sha256: string;
  fileName: string;
  manifest: ReleaseManifest;
  files: BundleFile[];
}

export interface BundleOptions {
  /** The release's version, x.y.z. */
  version: string;
  /** The repository's folder. */
  cwd: string;
  /** The commit or tag to build from (default HEAD). */
  ref?: string;
  /** Earlier releases, for "removed" (default: the v<x.y.z> tags older than version). */
  earlierRefs?: string[];
  /** Files to use instead of the ref's: a bundle of what isn't committed. */
  overrides?: Record<string, Uint8Array>;
  /** Also remove the managed paths deleted anywhere in the ref's history (default true). */
  history?: boolean;
}

const FILE_MODES = new Set(["100644", "100755"]);
const BLOCK = 512;
const RECORD = 20 * BLOCK; // what tar and git archive pad an archive to

export const bundleFileName = (version: string): string => `one-ai-memory-${version}.tar.gz`;

// ---- git --------------------------------------------------------------------------

function git(args: string[], cwd: string, input?: string): Buffer {
  const result = spawnSync("git", args, { cwd, input, maxBuffer: 1 << 30, windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr.toString("utf8").trim()}`);
  }
  return result.stdout;
}

/** Every entry of a commit's tree. */
export function listTree(ref: string, cwd: string): TreeEntry[] {
  const out = git(["ls-tree", "-r", "-z", "--full-tree", ref], cwd).toString("utf8");
  return out
    .split("\0")
    .filter(Boolean)
    .map((record) => {
      const tab = record.indexOf("\t");
      const [mode, type, sha] = record.slice(0, tab).split(" ") as [string, string, string];
      return { path: record.slice(tab + 1), mode, type, sha };
    });
}

/** The bytes of many blobs, by sha, in one `git cat-file --batch`. */
export function readBlobs(shas: string[], cwd: string): Map<string, Buffer> {
  const wanted = [...new Set(shas)];
  const blobs = new Map<string, Buffer>();
  if (wanted.length === 0) return blobs;
  const out = git(["cat-file", "--batch"], cwd, `${wanted.join("\n")}\n`);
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
function commitTime(ref: string, cwd: string): number {
  return Number(git(["log", "-1", "--format=%ct", ref], cwd).toString("utf8").trim());
}

/** The release tags (v<x.y.z>) older than a version, oldest first. */
export function earlierReleaseTags(version: string, cwd: string): string[] {
  return git(["tag", "--list", "v*"], cwd)
    .toString("utf8")
    .split(/\r?\n/)
    .filter((tag) => isReleaseVersion(tag.slice(1)) && compareVersions(tag.slice(1), version) < 0)
    .sort((a, b) => compareVersions(a.slice(1), b.slice(1)));
}

/**
 * Every path deleted by a commit reachable from a ref (renames count as a deletion and an
 * addition). Copies made by the Deploy button come from any commit of main, not only from
 * release tags: a file added and dropped between two tags may be in one of them.
 */
function deletedPaths(ref: string, cwd: string): string[] {
  const out = git(["log", "--format=", "--name-only", "--diff-filter=D", "--no-renames", "-z", ref], cwd).toString("utf8");
  return [...new Set(out.split("\0").map((path) => path.replace(/^\n+/, "")).filter(Boolean))];
}

/** Git's object id for a file's bytes, like gitBlobSha in src/bytes.ts without its promise. */
function gitBlobSha(bytes: Uint8Array): string {
  return createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}

// ---- the pieces of a bundle (pure) ---------------------------------------------

const byPath = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The managed paths of earlier releases that the new one no longer has, sorted.
 * Cumulative: a file dropped two releases ago is still listed, so a copy that
 * skipped releases loses it too.
 */
export function removedPaths(currentPaths: string[], earlierPathLists: string[][]): string[] {
  const now = new Set(currentPaths);
  const gone = new Set<string>();
  for (const list of earlierPathLists) {
    for (const path of list) if (isManagedPath(path) && !now.has(path)) gone.add(path);
  }
  return [...gone].sort(byPath);
}

function octal(value: number, digits: number): string {
  if (!Number.isSafeInteger(value) || value < 0 || value >= 8 ** digits) throw new Error(`Value out of range for tar: ${value}`);
  return `${value.toString(8).padStart(digits, "0")}\0`;
}

function tarHeader(name: string, size: number, { mode, mtime, type }: { mode: number; mtime: number; type: string }): Buffer {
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
function paxRecord(key: string, value: string): Buffer {
  const rest = Buffer.byteLength(` ${key}=${value}\n`);
  let length = rest + String(rest).length;
  if (String(length).length !== String(rest).length) length = rest + String(length).length;
  return Buffer.from(`${length} ${key}=${value}\n`, "utf8");
}

const padding = (size: number): Buffer => Buffer.alloc((BLOCK - (size % BLOCK)) % BLOCK);

/** A POSIX tar of files in the order given, no folders. `mtime` is in seconds. */
export function createTar(files: TarFile[], mtime: number): Buffer {
  const parts: Uint8Array[] = [];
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
function gzip(bytes: Uint8Array): Buffer {
  const out = gzipSync(bytes, { level: 9 });
  out[9] = 0xff;
  return out;
}

// ---- the bundle ---------------------------------------------------------------------

/** Builds the update bundle of a git ref. */
export function buildBundle({ version, cwd, ref = "HEAD", earlierRefs, overrides = {}, history = true }: BundleOptions): Bundle {
  if (!isReleaseVersion(version)) throw new Error(`Not a version (x.y.z): ${version}`);
  const tree = listTree(ref, cwd);
  if (tree.some((entry) => entry.path === RELEASE_FILE)) throw new Error(`${RELEASE_FILE} can't be a file of the repository.`);

  const unsafe = tree.find((entry) => !isSafePath(entry.path));
  if (unsafe) throw new Error(`${JSON.stringify(unsafe.path)}: the server would refuse this path in an update.`);

  const managed = tree.filter((entry) => isManagedPath(entry.path));
  for (const entry of managed) {
    if (entry.type !== "blob" || !FILE_MODES.has(entry.mode)) {
      throw new Error(`${entry.path}: only regular files can be part of an update (this is a ${entry.type} with mode ${entry.mode}).`);
    }
  }
  const blobs = readBlobs(
    managed.filter((entry) => !(entry.path in overrides)).map((entry) => entry.sha),
    cwd,
  );
  const files: BundleFile[] = managed.map(({ path, mode, sha }) => {
    const override = overrides[path];
    return override ? { path, mode, sha: gitBlobSha(override), bytes: override } : { path, mode, sha, bytes: blobs.get(sha)! };
  });
  for (const [path, bytes] of Object.entries(overrides)) {
    if (!tree.some((entry) => entry.path === path)) {
      if (!isManagedPath(path)) throw new Error(`${path} is not a managed file.`);
      files.push({ path, mode: "100644", sha: gitBlobSha(bytes), bytes });
    }
  }
  files.sort((a, b) => byPath(a.path, b.path));

  const earlier = (earlierRefs ?? earlierReleaseTags(version, cwd)).map((tag) => listTree(tag, cwd).map((entry) => entry.path));
  if (history) earlier.push(deletedPaths(ref, cwd));
  const manifest: ReleaseManifest = {
    schema: 1,
    version,
    files: Object.fromEntries(files.map(({ path, sha, mode }) => [path, { sha, mode }])),
    removed: removedPaths(files.map((file) => file.path), earlier),
  };
  const manifestBytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  const tar = createTar([{ path: RELEASE_FILE, bytes: manifestBytes, mode: "100644" }, ...files], commitTime(ref, cwd));
  const bytes = gzip(tar);
  return {
    bytes,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    fileName: bundleFileName(version),
    manifest,
    files,
  };
}
