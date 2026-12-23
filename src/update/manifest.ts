/** docs/version.json, the list of releases on the project's GitHub Pages site: its shape, checked field by field. */

import { compareVersions, isVersion, MAX_MANUAL, MAX_NOTE, MAX_NOTES, MAX_RELEASES } from "../release-format.ts";
import { BUNDLE_PREFIX, RELEASES_PREFIX } from "../version.ts";

export interface Release {
  version: string;
  /** YYYY-MM-DD. */
  date: string;
  /** The release's page on GitHub. */
  url: string;
  /** The update bundle (a release asset). */
  bundle: string;
  /** Lowercase hex sha256 of the bundle. */
  sha256: string;
  /** A security fix: shown prominently. */
  security: boolean;
  /** This release needs manual steps: no one-click update, show this text instead. */
  manual: { en: string; it: string } | null;
  notes: { en: string[]; it: string[] };
}

export interface VersionManifest {
  schema: 1;
  latest: string | null;
  /** Newest first. */
  releases: Release[];
}

class ManifestError extends Error {
  override name = "ManifestError";
}

const record = (value: unknown, what: string): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ManifestError(`${what} is not an object`);
  return value as Record<string, unknown>;
};

function shortText(value: unknown, max: number, what: string): string {
  if (typeof value !== "string" || value.length > max) throw new ManifestError(`${what} is not a text of at most ${max} characters`);
  return value;
}

/** An address under the project's releases, as written (anything a URL parser would rewrite, like "..", is refused). */
function projectUrl(value: unknown, prefix: string, what: string): string {
  if (typeof value !== "string" || value.length > 500 || !value.startsWith(prefix)) throw new ManifestError(`${what} is not under ${prefix}`);
  let href: string;
  try {
    href = new URL(value).href;
  } catch {
    throw new ManifestError(`${what} is not an address`);
  }
  if (href !== value || value.length === prefix.length) throw new ManifestError(`${what} is not a plain address under ${prefix}`);
  return value;
}

function notesOf(value: unknown, what: string): string[] {
  if (!Array.isArray(value) || value.length > MAX_NOTES) throw new ManifestError(`${what} is not a list of at most ${MAX_NOTES} notes`);
  return value.map((note, i) => shortText(note, MAX_NOTE, `${what}[${i}]`));
}

function releaseOf(value: unknown, index: number): Release {
  const what = `releases[${index}]`;
  const raw = record(value, what);
  if (!isVersion(raw.version)) throw new ManifestError(`${what}.version is not x.y.z`);
  if (typeof raw.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date)) throw new ManifestError(`${what}.date is not YYYY-MM-DD`);
  if (typeof raw.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(raw.sha256)) throw new ManifestError(`${what}.sha256 is not a lowercase sha256`);
  if (typeof raw.security !== "boolean") throw new ManifestError(`${what}.security is not true or false`);
  let manual: Release["manual"] = null;
  if (raw.manual !== null) {
    const m = record(raw.manual, `${what}.manual`);
    manual = { en: shortText(m.en, MAX_MANUAL, `${what}.manual.en`), it: shortText(m.it, MAX_MANUAL, `${what}.manual.it`) };
    if (!manual.en.trim()) throw new ManifestError(`${what}.manual.en is empty`);
  }
  const notes = record(raw.notes, `${what}.notes`);
  return {
    version: raw.version,
    date: raw.date,
    url: projectUrl(raw.url, RELEASES_PREFIX, `${what}.url`),
    bundle: projectUrl(raw.bundle, BUNDLE_PREFIX, `${what}.bundle`),
    sha256: raw.sha256,
    security: raw.security,
    manual,
    notes: { en: notesOf(notes.en, `${what}.notes.en`), it: notesOf(notes.it, `${what}.notes.it`) },
  };
}

/** Checks docs/version.json strictly: anything unexpected refuses the whole file. */
export function parseManifest(value: unknown): VersionManifest {
  const raw = record(value, "version.json");
  if (raw.schema !== 1) throw new ManifestError("unknown schema");
  if (!Array.isArray(raw.releases) || raw.releases.length > MAX_RELEASES) {
    throw new ManifestError(`releases is not a list of at most ${MAX_RELEASES}`);
  }
  const releases = raw.releases.map(releaseOf).sort((a, b) => compareVersions(b.version, a.version));
  for (let i = 1; i < releases.length; i++) {
    if (compareVersions(releases[i - 1]!.version, releases[i]!.version) === 0) throw new ManifestError(`${releases[i]!.version} is listed twice`);
  }
  const newest = releases[0]?.version ?? null;
  if (raw.latest !== newest) throw new ManifestError("latest is not the newest release");
  return { schema: 1, latest: newest, releases };
}
