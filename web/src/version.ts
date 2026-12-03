/**
 * The app's version and its updates, without the interface: comparing versions, the
 * cached GET /api/version, the update in progress and what this browser remembers.
 * The interface never knows its own version: it asks the server.
 */

import { useEffect, useSyncExternalStore } from "react";
import { invalidate, type Resource, useApi, VERSION_URL, type VersionStatus } from "./api.ts";
import { getLang, useLang } from "./i18n/index.ts";

/** "x.y.z" as three numbers; anything after them (pre-release, build) is ignored. */
function parts(version: string): [number, number, number] | null {
  const match = /^v?(\d{1,9})\.(\d{1,9})\.(\d{1,9})/.exec(version.trim());
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

/** Negative when a < b, 0 when equal (or not comparable), positive when a > b. */
export function compareVersions(a: string, b: string): number {
  const x = parts(a);
  const y = parts(b);
  if (!x || !y) return 0;
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

/** The language the cached release notes are in: the server answers in the request's language. */
let notesLang = getLang();

/** GET /api/version through the cache, asked again when the interface language changes. */
export function useVersion(): Resource<VersionStatus> {
  const lang = useLang();
  useEffect(() => {
    if (lang === notesLang) return;
    notesLang = lang;
    invalidate(VERSION_URL);
  }, [lang]);
  return useApi<VersionStatus>(VERSION_URL);
}

// ---- the update in progress ---------------------------------------------------------------

/** An update pushed to the owner's copy, waiting for Cloudflare to publish it. */
export interface Progress {
  target: string;
  commit: string | null;
  /** When it started (ms since the epoch). */
  since: number;
}

/*
 * Kept outside the components, so leaving Settings and coming back finds it again; after
 * a reload, the server's "pending" says the same until the new version runs.
 */
let progress: Progress | null = null;
const progressListeners = new Set<() => void>();

export function trackUpdate(next: Progress): void {
  progress = next;
  progressListeners.forEach((listener) => listener());
}

/**
 * The update started from this page, or the one the server says is pending. The server stops
 * reporting it once the new version runs: kept here, the page can still say it's done.
 */
export function useProgress(status: VersionStatus | undefined): Progress | null {
  const tracked = useSyncExternalStore(
    (listener) => {
      progressListeners.add(listener);
      return () => progressListeners.delete(listener);
    },
    () => progress,
  );
  const pending = tracked ? null : (status?.pending ?? null);
  useEffect(() => {
    if (!pending || progress) return;
    const since = Date.parse(pending.since);
    trackUpdate({ target: pending.target, commit: pending.commit, since: Number.isNaN(since) ? Date.now() : since });
  }, [pending]);
  if (tracked) return tracked;
  if (!pending) return null;
  const since = Date.parse(pending.since);
  return { target: pending.target, commit: pending.commit, since: Number.isNaN(since) ? Date.now() : since };
}

// ---- remembered in this browser -----------------------------------------------------------

const SEEN_KEY = "oam-version";
const DISMISSED_KEY = "oam-security-dismissed";

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // not saved: only this visit knows
  }
}

let seenChecked = false;

/**
 * Once per page load: the running version when this browser last saw an older one (an
 * update has completed since), else null. Remembers the running version either way.
 */
export function newlyUpdated(current: string): string | null {
  if (seenChecked) return null;
  seenChecked = true;
  const seen = readStored(SEEN_KEY);
  if (seen !== current) writeStored(SEEN_KEY, current);
  return seen && compareVersions(current, seen) > 0 ? current : null;
}

/** The security banner, hidden for one version: a newer release shows it again. */
let dismissed = readStored(DISMISSED_KEY);
const dismissListeners = new Set<() => void>();

export function dismissSecurityBanner(version: string): void {
  dismissed = version;
  writeStored(DISMISSED_KEY, version);
  dismissListeners.forEach((listener) => listener());
}

export function useDismissedSecurity(): string | null {
  return useSyncExternalStore(
    (listener) => {
      dismissListeners.add(listener);
      return () => dismissListeners.delete(listener);
    },
    () => dismissed,
  );
}

// ---- small checks on what the server sends ------------------------------------------------

/** "owner/name" on GitHub, or null. */
export function repoName(value: string | null | undefined): string | null {
  return value && /^[A-Za-z0-9-]{1,100}\/[A-Za-z0-9._-]{1,100}$/.test(value) ? value : null;
}

/** A commit's page on GitHub, when both look right. */
export function commitUrl(repo: string | null, sha: string | null): string | null {
  return repo && sha && /^[0-9a-f]{7,64}$/.test(sha) ? `https://github.com/${repo}/commit/${sha}` : null;
}

/** Only links to GitHub open from the interface. */
export function githubUrl(value: string | null | undefined): string | null {
  return value && /^https:\/\/github\.com\//.test(value) ? value : null;
}

/** The installation id in https://github.com/settings/installations/<id>. */
export function installationIdOf(enableUrl: string | null): number | null {
  const match = enableUrl ? /\/installations\/(\d{1,15})\/?$/.exec(enableUrl) : null;
  return match ? Number(match[1]) : null;
}
