/** The Worker's JSON API (src/web.ts), plus a small cache that pages subscribe to. */

import { useCallback, useEffect, useSyncExternalStore } from "react";

export interface Session {
  login: string;
  githubId: string;
  repo: string;
  branch: string;
  mcpUrl: string;
}

export interface MemoryEntry {
  path: string;
  title: string | null;
  bytes: number;
  entries: number;
  updated: string | null;
  updatedBy: string | null;
  protected: boolean;
}

export interface MemoryIndex {
  commit: string;
  proposals: number;
  files: MemoryEntry[];
}

export interface MemoryFile {
  path: string;
  content: string;
  version: string;
  protected: boolean;
}

export interface Change {
  sha: string;
  date: string;
  subject: string;
  label: string;
  client: string;
  sensitive: boolean;
}

export interface SearchHit {
  path: string;
  title: string | null;
  score: number;
  snippet: string;
}

export interface PendingProposal {
  id: string;
  date: string;
  author: string;
  rule: string;
  target: string;
  when: string | null;
  why: string | null;
  body: string;
  section: string;
  line: string;
  rules: string[];
}

export interface DecidedProposal extends Change {
  decision: "approved" | "discarded";
  rule: string;
}

export interface Proposals {
  pending: PendingProposal[];
  decided: DecidedProposal[];
  globalRules: string[];
}

export interface Connection {
  id: string;
  label: string;
  clientName: string;
  canWrite: boolean;
  createdAt: string;
  lastUsed: string | null;
  activity: number[];
}

export interface Connections {
  mcpUrl: string;
  connections: Connection[];
}

export interface Settings {
  protectedPaths: string[];
  blockSensitive: boolean;
  source: "saved" | "default";
  repo: string;
  branch: string;
  lastChange: Change | null;
  tokenExpiresAt: string | null;
  sensitiveExceptions: Change[];
}

export class ApiError extends Error {
  readonly status: number;
  readonly data: Record<string, unknown>;
  constructor(status: number, message: string, data: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.data = data;
  }
  get signedOut(): boolean {
    return this.status === 401;
  }
  get sensitive(): string | null {
    return typeof this.data.sensitive === "string" ? this.data.sensitive : null;
  }
}

export async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    credentials: "same-origin",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const error = new ApiError(response.status, String(data.error ?? `Errore ${response.status}`), data);
    if (error.signedOut) signedOut();
    throw error;
  }
  return data as T;
}

// ---- cache ---------------------------------------------------------------------

interface Entry {
  data?: unknown;
  error?: ApiError | Error;
  loading: boolean;
  promise?: Promise<void>;
  stale: boolean;
}

const cache = new Map<string, Entry>();
const listeners = new Set<() => void>();
let version = 0;

function notify(): void {
  version++;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function load(url: string): void {
  if (isSignedOut) return; // signing in again reloads the whole page
  const entry = cache.get(url) ?? { loading: false, stale: true };
  if (entry.promise) return;
  entry.loading = true;
  entry.stale = false;
  entry.promise = request<unknown>("GET", url).then(
    (data) => {
      entry.data = data;
      entry.error = undefined;
    },
    (error: Error) => {
      entry.error = error;
    },
  ).finally(() => {
    entry.loading = false;
    entry.promise = undefined;
    notify();
  });
  cache.set(url, entry);
  notify();
}

/** Marks cached answers as stale (all, or those whose URL starts with a prefix) and reloads those in use. */
export function invalidate(...prefixes: string[]): void {
  for (const [url, entry] of cache) {
    if (prefixes.length === 0 || prefixes.some((p) => url.startsWith(p))) entry.stale = true;
  }
  notify();
}

export interface Resource<T> {
  data: T | undefined;
  error: ApiError | Error | undefined;
  loading: boolean;
  reload: () => void;
}

/** Reads an API URL through the cache; `null` skips the request. */
export function useApi<T>(url: string | null): Resource<T> {
  useSyncExternalStore(subscribe, () => version);
  useEffect(() => {
    if (!url) return;
    const entry = cache.get(url);
    if (!entry || (entry.stale && !entry.promise)) load(url);
  });
  const reload = useCallback(() => {
    if (url) {
      const entry = cache.get(url);
      if (entry) entry.stale = true;
      load(url);
    }
  }, [url]);
  const entry = url ? cache.get(url) : undefined;
  return {
    data: entry?.data as T | undefined,
    error: entry?.error,
    loading: !entry || entry.loading,
    reload,
  };
}

// ---- signed-out state ---------------------------------------------------------------

let onSignedOut: (() => void) | undefined;
let isSignedOut = false;

export function whenSignedOut(callback: () => void): void {
  onSignedOut = callback;
}

/** Stops every request (no retry loop on 401) and shows the sign-in page. */
function signedOut(): void {
  if (isSignedOut) return;
  isSignedOut = true;
  onSignedOut?.();
}
