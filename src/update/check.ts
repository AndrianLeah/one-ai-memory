/**
 * Whether a newer version is out. The list of releases is read only when the
 * owner opens the web interface (never on MCP requests, no cron), and kept for
 * 12 hours (1 hour after a failure) in this isolate and in KV.
 */

import { fromUtf8, readAtMost } from "../bytes.ts";
import { type GithubFetch, USER_AGENT } from "../github.ts";
import type { AppKV } from "../kv.ts";
import { MAX_MANIFEST_BYTES } from "../release-format.ts";
import { VERSION, VERSION_URL } from "../version.ts";
import { parseManifest, type VersionManifest } from "./manifest.ts";
import { forgetPending } from "./pending.ts";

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

/** GitHub Pages answers in well under a second: a slow answer counts as a failed check, never a page that hangs. */
const CHECK_TIMEOUT_MS = 5000;

/** This isolate's copy of the check, and when it last asked GitHub Pages. */
let memo: { check: UpdateCheck; until: number } | undefined;

let lastFetch = Number.NEGATIVE_INFINITY;

/** Forgets what this isolate knows (tests). */
export function forgetUpdateCheck(): void {
  memo = undefined;
  lastFetch = Number.NEGATIVE_INFINITY;
  forgetPending();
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
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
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
