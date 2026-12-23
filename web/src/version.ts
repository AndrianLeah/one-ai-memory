/**
 * The app's version and its updates, without the interface: the cached GET /api/version, the
 * update in progress and what this browser remembers. The interface never knows its own version:
 * it asks the server. Its components are in components/updates/.
 */

import { useEffect, useSyncExternalStore } from "react";
import { compareVersions } from "../../src/release-format.ts";
import { invalidate, type Resource, useApi, type VersionStatus } from "./api/index.ts";
import { getLang, useLang } from "./i18n/index.ts";

/** The language the cached release notes are in: the server answers in the request's language. */
let notesLang = getLang();

/** GET /api/version through the cache, asked again when the interface language changes. */
export function useVersion(): Resource<VersionStatus> {
  const lang = useLang();
  useEffect(() => {
    if (lang === notesLang) return;
    notesLang = lang;
    invalidate("GET /api/version");
  }, [lang]);
  return useApi("GET /api/version");
}

// ---- the update in progress ---------------------------------------------------------------

/** An update pushed to the owner's copy, waiting for Cloudflare to publish it. */
export interface Progress {
  target: string;
  commit: string | null;
  /** When it started (ms since the epoch). */
  since: number;
}

function progressOf(pending: NonNullable<VersionStatus["pending"]>): Progress {
  const since = Date.parse(pending.since);
  return { target: pending.target, commit: pending.commit, since: Number.isNaN(since) ? Date.now() : since };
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
    () => progress,
  );
  const pending = tracked ? null : (status?.pending ?? null);
  useEffect(() => {
    if (pending && !progress) trackUpdate(progressOf(pending));
  }, [pending]);
  return tracked ?? (pending && progressOf(pending));
}

/** A new version is out and not on its way yet: the dot on the Settings tab. */
export function updateAvailable(status: VersionStatus | undefined, progress: Progress | null): boolean {
  return !!status?.behind && !status.pending && !progress;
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
    () => dismissed,
  );
}
