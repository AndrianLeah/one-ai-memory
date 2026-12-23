/** A release's bundle, a GitHub Release asset: the one version.json announced, holding exactly the files it lists. */

import { type Bytes, fromUtf8, gunzipAtMost, sha256Hex } from "../bytes.ts";
import { isManagedPath, MAX_FILES, RELEASE_FILE } from "../release-format.ts";
import { parseTar, type TarEntry } from "../tar.ts";
import type { Release } from "./manifest.ts";

/** Inflated, the bundle must still fit easily in a Worker's 128 MB. */
const MAX_INFLATED_BYTES = 64 * 1024 * 1024;

export interface BundleFile {
  path: string;
  /** Git blob sha of the file, from the release json. */
  sha: string;
  mode: "100644" | "100755";
  bytes: Bytes;
}

export interface Bundle {
  version: string;
  files: BundleFile[];
  /** Managed paths of earlier releases that this one no longer has. */
  removed: string[];
}

/** The bundle is not the one version.json announced, or not a valid one. */
export class BundleError extends Error {
  override name = "BundleError";
}

/**
 * Checks a downloaded bundle against version.json (sha256), then its content:
 * the release json first, then exactly the files it lists, all at managed paths.
 */
export async function readBundle(bytes: Uint8Array, expected: Pick<Release, "version" | "sha256">): Promise<Bundle> {
  if ((await sha256Hex(bytes)) !== expected.sha256) throw new BundleError("The bundle's sha256 is not the one version.json lists.");
  return unpackBundle(bytes, expected.version);
}

/** The content of a bundle whose sha256 was already checked. */
export async function unpackBundle(bytes: Uint8Array, version: string): Promise<Bundle> {
  let entries: TarEntry[];
  try {
    entries = parseTar(await gunzipAtMost(bytes, MAX_INFLATED_BYTES));
  } catch (error) {
    throw new BundleError(`The bundle is not a gzipped tar of a sensible size (${error instanceof Error ? error.message : String(error)}).`);
  }
  const [first, ...rest] = entries;
  if (first?.path !== RELEASE_FILE) throw new BundleError(`The bundle does not start with ${RELEASE_FILE}.`);
  let release: Record<string, unknown>;
  try {
    release = JSON.parse(fromUtf8(first.bytes)) as Record<string, unknown>;
  } catch {
    throw new BundleError(`${RELEASE_FILE} is not JSON.`);
  }
  if (!release || typeof release !== "object" || release.schema !== 1 || release.version !== version) {
    throw new BundleError(`${RELEASE_FILE} is not the one of ${version}.`);
  }
  const listed = release.files;
  if (!listed || typeof listed !== "object" || Array.isArray(listed)) throw new BundleError(`${RELEASE_FILE} lists no files.`);
  const info = new Map<string, Pick<BundleFile, "sha" | "mode">>();
  for (const [path, value] of Object.entries(listed as Record<string, unknown>)) {
    if (!isManagedPath(path)) throw new BundleError(`Refused path in the bundle: ${JSON.stringify(path)}.`);
    const { sha, mode } = (value ?? {}) as { sha?: unknown; mode?: unknown };
    if (typeof sha !== "string" || !/^[0-9a-f]{40}$/.test(sha) || (mode !== "100644" && mode !== "100755")) {
      throw new BundleError(`Invalid sha or mode for ${path}.`);
    }
    info.set(path, { sha, mode });
  }
  if (info.size > MAX_FILES) throw new BundleError("Too many files in the bundle.");
  const files: BundleFile[] = [];
  const seen = new Set<string>();
  for (const entry of rest) {
    const meta = info.get(entry.path);
    if (!meta || seen.has(entry.path)) throw new BundleError(`Unexpected file in the bundle: ${JSON.stringify(entry.path)}.`);
    seen.add(entry.path);
    files.push({ path: entry.path, ...meta, bytes: entry.bytes });
  }
  if (files.length !== info.size) throw new BundleError("Files listed in the release json are missing from the bundle.");
  if (!Array.isArray(release.removed)) throw new BundleError(`${RELEASE_FILE} has no "removed" list.`);
  const removed = new Set<string>();
  for (const path of release.removed) {
    if (typeof path !== "string" || !isManagedPath(path) || info.has(path)) throw new BundleError(`Refused removed path: ${JSON.stringify(path)}.`);
    removed.add(path);
  }
  return { version, files, removed: [...removed] };
}

/** The file as text when it is valid UTF-8 without NUL bytes (sent as a tree entry's content), else null (uploaded as a blob). */
export function textOf(bytes: Bytes): string | null {
  try {
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    return text.includes("\0") ? null : text;
  } catch {
    return null;
  }
}
