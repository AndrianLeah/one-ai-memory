/**
 * The answers the pages read through, kept by the address that gave them. No React here:
 * a page subscribes, and reads again when the version changes (useApi in index.ts).
 */

import { ApiError, changesElsewhere, type GetRoute, type Send } from "./client.ts";

/** An answer older than this is looked at again (keepFresh). */
const MAX_AGE = 30_000;

export interface Answer {
  data: unknown;
  /** Why there is nothing to show. A later look that fails says nothing: the page keeps what it has. */
  error: Error | undefined;
  loading: boolean;
}

/**
 * The new answer, with every part that is equal to the one before kept as the object it was: a
 * dialog that starts from a part of an answer doesn't start again because the rest was refreshed.
 */
export function keepSame(before: unknown, after: unknown): unknown {
  if (before === after) return before;
  if (typeof before !== "object" || typeof after !== "object" || !before || !after || Array.isArray(before) !== Array.isArray(after)) return after;
  const old = before as Record<string, unknown>;
  const entries = Object.entries(after).map(([name, value]) => [name, keepSame(old[name], value)] as const);
  if (entries.length === Object.keys(old).length && entries.every(([name, value]) => name in old && old[name] === value)) return before;
  return Array.isArray(after) ? entries.map(([, value]) => value) : Object.fromEntries(entries);
}

interface Entry {
  data?: unknown;
  /** What the last request ended with, when it failed. */
  error?: Error;
  /** The request on its way. */
  pending?: Promise<void>;
  /** Something changed since the answer was asked for. */
  stale: boolean;
  at: number;
}

export interface Cache {
  subscribe: (listener: () => void) => () => void;
  /** Changes whenever an answer does. */
  version: () => number;
  read: (key: string) => Answer;
  /** Loads what was never loaded, or was marked as stale. */
  ensure: (key: string) => void;
  /** As ensure, and tries again what failed or is old: for when a page opens or gets the focus back. */
  refresh: (key: string) => void;
  /** Loads it now, or after the request on its way; resolves once that answer (or error) is in. */
  reload: (key: string) => Promise<void>;
  /** Puts an answer in by hand: what a POST gave back is what the GET would. */
  set: (key: string, data: unknown) => void;
  /** Changes an answer there is by what a write said, until it is read again. */
  change: (key: string, update: (data: unknown) => unknown) => void;
  /** Marks answers as stale (all, or those whose address starts with one of these); those on screen load again. */
  invalidate: (...prefixes: string[]) => void;
  /** No more requests: the owner is signed out, and signing in reloads the page. */
  stop: () => void;
}

/**
 * For a page that shows an answer: reads it now if it is missing, failed or old, and again when the window
 * gets the focus back, if it can have changed meanwhile. What it returns ends that.
 */
export function keepFresh(cache: Cache, route: GetRoute, key: string, window: EventTarget): () => void {
  const refresh = () => cache.refresh(key);
  refresh();
  if (changesElsewhere(route)) window.addEventListener("focus", refresh);
  return () => window.removeEventListener("focus", refresh);
}

export function createCache({ load, now = Date.now }: { load: Send; now?: () => number }): Cache {
  const entries = new Map<string, Entry>();
  const listeners = new Set<() => void>();
  /** The reloads waiting for a request on its way to end: one a key, whoever asked. */
  const following = new Map<string, Promise<void>>();
  let version = 0;
  let stopped = false;

  const notify = () => {
    version++;
    for (const listener of listeners) listener();
  };

  const put = (key: string, entry: Entry) => {
    entries.set(key, entry);
    notify();
  };

  const fetchNow = (key: string): Promise<void> => {
    if (stopped) return Promise.resolve();
    const before = entries.get(key);
    const entry: Entry = { stale: false, at: 0, ...before };
    entry.stale = false;
    const pending = load(key).then(
      (data) => ({ data: keepSame(entry.data, data), error: undefined, at: now() }),
      // What is gone goes from the page too; any other failure leaves there what it shows.
      (error: Error) => ({ error, ...(error instanceof ApiError && error.status === 404 && { data: undefined }) }),
    ).then((result) => {
      if (entry.pending !== pending) return; // an answer put in by hand came first
      Object.assign(entry, result, { pending: undefined });
      notify();
    });
    entry.pending = pending;
    put(key, entry);
    return pending;
  };

  // An answer already on its way may have been asked for before the change a reload is about.
  const reload = (key: string): Promise<void> => {
    const pending = entries.get(key)?.pending;
    if (!pending) return fetchNow(key);
    let next = following.get(key);
    if (!next) {
      next = pending.then(() => {
        following.delete(key);
        return fetchNow(key);
      });
      following.set(key, next);
    }
    return next;
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    version: () => version,
    read(key) {
      const entry = entries.get(key);
      return { data: entry?.data, error: entry?.data === undefined ? entry?.error : undefined, loading: !entry || entry.pending !== undefined };
    },
    ensure(key) {
      const entry = entries.get(key);
      if (!entry || (entry.stale && !entry.pending)) void fetchNow(key);
    },
    refresh(key) {
      const entry = entries.get(key);
      if (entry?.pending) return;
      if (!entry || entry.stale || entry.error || now() - entry.at > MAX_AGE) void fetchNow(key);
    },
    reload,
    set: (key, data) => {
      const before = entries.get(key);
      if (before) before.pending = undefined;
      put(key, { data, stale: false, at: now() });
    },
    change(key, update) {
      const entry = entries.get(key);
      if (entry?.data === undefined) return;
      // The answer on its way was asked for before the write: it doesn't count, and is asked for again.
      if (entry.pending) Object.assign(entry, { pending: undefined, stale: true });
      entry.data = update(entry.data);
      notify();
    },
    invalidate(...prefixes) {
      for (const [key, entry] of entries) {
        if (prefixes.length === 0 || prefixes.some((prefix) => key.startsWith(prefix))) entry.stale = true;
      }
      notify();
    },
    stop: () => {
      stopped = true;
    },
  };
}
