/**
 * Which version this server runs, and whether a newer one is out.
 *
 * package.json's "version" is the only source: the Worker imports it, and the
 * web interface asks the server. The list of releases is docs/version.json on
 * the project's GitHub Pages site. It is read only when the owner opens the web
 * interface (never on MCP requests, no cron), and kept for 12 hours (1 hour
 * after a failure) in this isolate and in KV.
 *
 *   GET  /api/version          the state below
 *   POST /api/version/check    the same, after asking GitHub Pages again (at most once a minute per isolate)
 */

import pkg from "../package.json" with { type: "json" };
import { fromUtf8, readAtMost } from "./bytes.ts";
import type { Lang, Runtime } from "./config.ts";
import type { GithubFetch } from "./githubapp.ts";
import type { AppKV } from "./store.ts";

/** The version this Worker was built from. */
export const VERSION: string = pkg.version;

/** Where the releases are announced: fixed here, never taken from a request. */
export const VERSION_URL = "https://andrianleah.github.io/one-ai-memory/version.json";
export const RELEASES_PREFIX = "https://github.com/AndrianLeah/one-ai-memory/releases/";
export const BUNDLE_PREFIX = "https://github.com/AndrianLeah/one-ai-memory/releases/download/";

// ---- versions ----------------------------------------------------------------------

const VERSION_PATTERN = /^(\d{1,9})\.(\d{1,9})\.(\d{1,9})(?:[-+][0-9A-Za-z.+-]{1,64})?$/;

/** x.y.z as numbers; whatever follows (a pre-release or build suffix) is ignored. Null when it is not a version. */
export function parseVersion(version: string): [number, number, number] | null {
  const match = VERSION_PATTERN.exec(version);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

export const isVersion = (value: unknown): value is string => typeof value === "string" && parseVersion(value) !== null;

/** Negative when a is older than b, 0 when they are the same x.y.z, positive when a is newer. Not a version counts as 0.0.0. */
export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a) ?? [0, 0, 0];
  const y = parseVersion(b) ?? [0, 0, 0];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! < y[i]! ? -1 : 1;
  return 0;
}

// ---- version.json -------------------------------------------------------------------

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

const MAX_RELEASES = 20;
const MAX_NOTES = 50;
const MAX_NOTE = 1000;
const MAX_MANUAL = 4000;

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

// ---- the check -----------------------------------------------------------------------

export interface UpdateCheck {
  /** The last list read successfully (kept through a failed check), or null. */
  manifest: VersionManifest | null;
  checkedAt: string | null;
  /** The last attempt to read the list failed. */
  failed: boolean;
  /** The server version that made the check: after an update, the list is read again. */
  version?: string | null;
}

const CHECK_KEY = "update-check:v1";
const CHECK_TTL = 12 * 3600;
const FAILED_TTL = 3600;
const FORCE_EVERY_MS = 60_000;
const MAX_MANIFEST_BYTES = 256_000;
/** GitHub Pages answers in well under a second: a slow answer counts as a failed check, never a page that hangs. */
const CHECK_TIMEOUT_MS = 5000;

/** This isolate's copy of the check, and when it last asked GitHub Pages. */
let memo: { check: UpdateCheck; until: number } | undefined;
let lastFetch = Number.NEGATIVE_INFINITY;

/** Forgets what this isolate knows (tests). */
export function forgetUpdateCheck(): void {
  memo = undefined;
  lastFetch = Number.NEGATIVE_INFINITY;
  ownPending = undefined;
}

const ttlOf = (check: UpdateCheck) => (check.failed ? FAILED_TTL : CHECK_TTL);

async function storedCheck(kv: AppKV): Promise<UpdateCheck | null> {
  try {
    const raw = (await kv.get(CHECK_KEY, "json")) as Record<string, unknown> | null;
    if (!raw || typeof raw !== "object" || typeof raw.checkedAt !== "string" || Number.isNaN(Date.parse(raw.checkedAt))) return null;
    const manifest = raw.manifest === null || raw.manifest === undefined ? null : parseManifest(raw.manifest);
    if (raw.failed !== true && !manifest) return null;
    return { manifest, checkedAt: raw.checkedAt, failed: raw.failed === true, version: typeof raw.version === "string" ? raw.version : null };
  } catch {
    return null; // an old or broken entry: read the list again
  }
}

/**
 * The cached check, from this isolate or from KV, while it is fresh and was made by
 * this version: a list read before an update may not know the version now running.
 */
async function cachedCheck(kv: AppKV, now: number, current: string): Promise<UpdateCheck | null> {
  if (memo && memo.until > now && memo.check.version === current) return memo.check;
  const stored = await storedCheck(kv);
  if (!stored || stored.version !== current) return null;
  const until = Date.parse(stored.checkedAt!) + ttlOf(stored) * 1000;
  if (until <= now) return null;
  memo = { check: stored, until };
  return stored;
}

/**
 * Whether a newer version is out. With `force` (the owner's "Check now"),
 * GitHub Pages is asked again, at most once a minute per isolate; otherwise the
 * cached answer is used while it is fresh.
 */
export async function checkForUpdates(
  kv: AppKV,
  fetchImpl: GithubFetch,
  options: { force?: boolean; now?: number; current?: string } = {},
): Promise<UpdateCheck> {
  const now = options.now ?? Date.now();
  const current = options.current ?? VERSION;
  const force = options.force === true && now - lastFetch >= FORCE_EVERY_MS;
  if (!force) {
    const cached = await cachedCheck(kv, now, current);
    if (cached) return cached;
  }
  const previous = memo?.check.manifest ?? (await storedCheck(kv))?.manifest ?? null;
  lastFetch = now;
  let check: UpdateCheck;
  try {
    const response = await fetchImpl(VERSION_URL, {
      headers: { Accept: "application/json", "User-Agent": "one-ai-memory" },
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`GitHub Pages answered ${response.status}`);
    const text = fromUtf8(await readAtMost(response.body, MAX_MANIFEST_BYTES));
    check = { manifest: parseManifest(JSON.parse(text)), checkedAt: new Date(now).toISOString(), failed: false, version: current };
  } catch (error) {
    console.warn("Could not check for a new version", error);
    check = { manifest: previous, checkedAt: new Date(now).toISOString(), failed: true, version: current };
  }
  memo = { check, until: now + ttlOf(check) * 1000 };
  try {
    const stored = check.failed
      ? { failed: true, checkedAt: check.checkedAt, manifest: check.manifest, version: current }
      : { checkedAt: check.checkedAt, manifest: check.manifest, version: current };
    await kv.put(CHECK_KEY, JSON.stringify(stored), { expirationTtl: ttlOf(check) });
  } catch (error) {
    console.warn("Could not cache the version check", error);
  }
  return check;
}

// ---- an update on its way --------------------------------------------------------------

/** An update was pushed to the owner's copy: Workers Builds is deploying it. */
export interface PendingUpdate {
  target: string;
  commit: string;
  since: string;
}

const PENDING_KEY = "update-pending:v1";
const PENDING_TTL = 24 * 3600;
const OWN_WRITE_MS = 60_000;

/** The last pending update this isolate wrote: KV may not return it yet on the very next request. */
let ownPending: { value: PendingUpdate; at: number } | undefined;

export async function writePending(kv: AppKV, value: PendingUpdate): Promise<void> {
  ownPending = { value, at: Date.now() };
  await kv.put(PENDING_KEY, JSON.stringify(value), { expirationTtl: PENDING_TTL });
}

/** The update on its way, while this Worker still runs an older version; forgotten once it runs `target` or newer. */
export async function readPending(kv: AppKV, current = VERSION, now = Date.now()): Promise<PendingUpdate | null> {
  let value: PendingUpdate | null = null;
  try {
    const raw = (await kv.get(PENDING_KEY, "json")) as PendingUpdate | null;
    if (raw && isVersion(raw.target) && typeof raw.commit === "string" && typeof raw.since === "string") value = raw;
  } catch {
    value = null;
  }
  if (!value && ownPending && now - ownPending.at < OWN_WRITE_MS) value = ownPending.value;
  if (!value) return null;
  if (compareVersions(current, value.target) >= 0) {
    ownPending = undefined;
    try {
      await kv.delete(PENDING_KEY);
    } catch (error) {
      console.warn("Could not forget the finished update", error);
    }
    return null;
  }
  return { target: value.target, commit: value.commit, since: value.since };
}

// ---- what the web interface shows ----------------------------------------------------

export interface VersionState {
  current: string;
  latest: string | null;
  behind: boolean;
  /** Releases newer than this one, newest first, in the request's language. */
  releases: Array<{ version: string; date: string; url: string; notes: string[]; security: boolean; manual: string | null }>;
  /** One of them is a security fix. */
  security: boolean;
  checkedAt: string | null;
  checkFailed: boolean;
  /**
   * How this server is updated: "app" with one click (the owner's copy of the project is
   * linked to the GitHub App), "enable" once the copy is added to the app's installation
   * (enableUrl), "terminal" with `npm run update` (manual mode, or installed from a terminal:
   * no copy of the project on GitHub). `worker` is the Worker's name, to find it in
   * Cloudflare's dashboard (null when unknown).
   */
  updates: { mode: "app" | "enable" | "terminal"; repo: string | null; enableUrl: string | null; worker: string | null };
  pending: PendingUpdate | null;
}

/** Where this server is, as far as updates care: how it was installed and the address it answers at. */
export interface UpdateContext {
  /** Deployed by `npm run setup` or `npm run update` (INSTALL_SOURCE "terminal"): there is no copy to link. */
  terminal?: boolean;
  /** The request's hostname: on workers.dev, its first label is the Worker's name. */
  hostname?: string;
}

/** The Worker's name: the first label of its workers.dev address, else the one in the linked copy's wrangler.jsonc. */
function workerName(rt: Pick<Runtime, "installation">, hostname: string | undefined): string | null {
  const host = hostname?.toLowerCase() ?? "";
  const label = host.endsWith(".workers.dev") ? host.split(".")[0]! : "";
  const name = /^[a-z0-9][a-z0-9-]{0,62}$/.test(label) ? label : (rt.installation?.codeWorker ?? "");
  return /^[A-Za-z0-9][A-Za-z0-9_-]{0,62}$/.test(name) ? name : null;
}

export function updateMode(rt: Pick<Runtime, "mode" | "installation">, context: UpdateContext = {}): VersionState["updates"] {
  const inst = rt.installation;
  const worker = workerName(rt, context.hostname);
  if (rt.mode === "wizard" && inst?.app && inst.codeRepo) return { mode: "app", repo: inst.codeRepo, enableUrl: null, worker };
  if (rt.mode === "manual" || !inst?.app || context.terminal) return { mode: "terminal", repo: null, enableUrl: null, worker };
  return {
    mode: "enable",
    repo: null,
    enableUrl: inst.installationId ? `https://github.com/settings/installations/${inst.installationId}` : null,
    worker,
  };
}

export async function versionState(
  kv: AppKV,
  rt: Pick<Runtime, "mode" | "installation">,
  uiLang: Lang,
  fetchImpl: GithubFetch,
  options: { force?: boolean; current?: string } & UpdateContext = {},
): Promise<VersionState> {
  const current = options.current ?? VERSION;
  const lang: Lang = uiLang === "it" ? "it" : "en"; // release notes are written in Italian and English
  const check = await checkForUpdates(kv, fetchImpl, { force: options.force, current });
  const newer = (check.manifest?.releases ?? []).filter((r) => compareVersions(r.version, current) > 0);
  // A list published moments before this version reached GitHub Pages may not name it yet.
  const listed = check.manifest?.latest ?? null;
  return {
    current,
    latest: listed && compareVersions(listed, current) < 0 ? current : listed,
    behind: newer.length > 0,
    releases: newer.map((r) => ({
      version: r.version,
      date: r.date,
      url: r.url,
      notes: r.notes[lang].length ? r.notes[lang] : r.notes.en,
      security: r.security,
      manual: r.manual ? r.manual[lang].trim() || r.manual.en : null,
    })),
    security: newer.some((r) => r.security),
    checkedAt: check.checkedAt,
    checkFailed: check.failed,
    updates: updateMode(rt, options),
    pending: await readPending(kv, current),
  };
}
