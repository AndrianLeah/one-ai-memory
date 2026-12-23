/**
 * What a release is made of, for the server that installs it (src/update/) and
 * for the scripts that make it (scripts/): the file names, the limits, which paths an update may
 * write and how versions compare. No dependencies, so Node, the Worker and the interface can all
 * import it: a limit written once can't differ between who publishes and who installs.
 */

/** The bundle's first file: the version, every file's git blob sha and mode, and the paths that are gone. */
export const RELEASE_FILE = "one-ai-memory-release.json";
/** Top-level folders never written in an owner's copy: the website, the design sources, GitHub's settings. */
const UNMANAGED_FOLDERS: readonly string[] = ["docs", "design", ".github"];

export const MAX_BUNDLE_BYTES = 20 * 1024 * 1024;
export const MAX_FILES = 5000;
/** Binary files that may change from one release to the next: each costs the installer one more request. */
export const MAX_BINARY_CHANGES = 30;
/** docs/version.json: installations refuse a list past any of these, whatever its content. */
export const MAX_MANIFEST_BYTES = 256_000;
export const MAX_RELEASES = 20;
export const MAX_NOTES = 50;
export const MAX_NOTE = 1000;
export const MAX_MANUAL = 4000;

// ---- paths ---------------------------------------------------------------------------

/** A relative path inside a repository: no empty, ".", ".." or ".git" segment, no backslash or control character. */
export function isSafePath(path: string): boolean {
  if (!path || path.length > 400 || path.startsWith("/") || path.includes("\\") || /[\u0000-\u001f\u007f]/.test(path)) return false;
  return path.split("/").every((segment) => segment !== "" && segment !== "." && segment !== ".." && segment.toLowerCase() !== ".git");
}

/** A file an update may write or delete in the owner's copy: never docs, design or .github (a folder, or a file by that name), whatever the case. */
export function isManagedPath(path: string): boolean {
  return isSafePath(path) && !UNMANAGED_FOLDERS.includes(path.split("/")[0]!.toLowerCase());
}

// ---- versions ----------------------------------------------------------------------

const VERSION_PATTERN = /^(\d{1,9})\.(\d{1,9})\.(\d{1,9})(?:[-+][0-9A-Za-z.+-]{1,64})?$/;
const RELEASE_VERSION_PATTERN = /^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/;

/** x.y.z as numbers; whatever follows (a pre-release or build suffix) is ignored. Null when it is not a version. */
export function parseVersion(version: string): [number, number, number] | null {
  const match = VERSION_PATTERN.exec(version);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

export const isVersion = (value: unknown): value is string => typeof value === "string" && parseVersion(value) !== null;

/**
 * A version this project releases: exactly x.y.z, no leading zeros, nothing after it. Stricter than isVersion on
 * purpose: installations read what earlier or later scripts wrote, the scripts decide what is written.
 */
export const isReleaseVersion = (value: unknown): value is string => typeof value === "string" && RELEASE_VERSION_PATTERN.test(value);

/** Negative when a is older than b, 0 when they are the same x.y.z, positive when a is newer. Not a version counts as 0.0.0. */
export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a) ?? [0, 0, 0];
  const y = parseVersion(b) ?? [0, 0, 0];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! < y[i]! ? -1 : 1;
  return 0;
}
