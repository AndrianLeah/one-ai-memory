/** The Worker's JSON API (src/web.ts), plus a small cache that pages subscribe to. */

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { getLang, t } from "./i18n/index.ts";

export interface Session {
  login: string;
  githubId: string;
  repo: string;
  branch: string;
  mcpUrl: string;
  /** Language the memory itself is written in (file names, starter notes). */
  memoryLang: "it" | "en";
  mode: "wizard" | "manual";
}

/** GET /api/setup: where the setup wizard stands. Public: no session needed. */
export type SetupStep = "github" | "signin" | "repo" | "profile" | "connect" | "done";

/**
 * Something the owner has to fix before going on:
 * - step "github": app_gone (the app created earlier was deleted, or its key revoked);
 * - step "repo": wrong_install (installed on another account), no_repo (no repository
 *   given), repo_public (only public ones), all_repos (installed on "All repositories").
 * An app created under the wrong account is not in the status: the server redirects to
 * /?setup=wrong_account&app=…&account=…&type=… instead (pages/setup.tsx).
 */
export type SetupError =
  | "app_gone"
  | "wrong_install"
  | "no_repo"
  | "repo_public"
  | "all_repos"
  /** GitHub didn't answer about a repository that could be the copy of the project: no memory is chosen meanwhile. */
  | "copy_check_failed"
  /** More repositories than the server opens to tell the memory from the copy of the project. */
  | "too_many_repos"
  /** After the setup: the app no longer sees the memory repository as a private one (it is kept as it is). */
  | "memory_missing";

export type SetupStatus =
  | { mode: "manual"; step: "done" }
  | {
      mode: "wizard";
      step: SetupStep;
      signedIn: boolean;
      /**
       * GitHub login allowed to set up (OWNER_GITHUB_LOGIN): null when missing, and for
       * signed-out visitors once the setup is complete.
       */
      ownerLogin: string | null;
      ownerMissing: boolean;
      /** Language chosen at step 1 for the starter notes. */
      lang: "it" | "en" | null;
      mcpUrl: string;
      /** github.com/new, prefilled with a private repository. */
      newRepoUrl: string;
      /** Where the owner installs the GitHub App on the memory repository (signed in only). */
      installUrl: string | null;
      /**
       * The GitHub page where the owner changes the app's installation, which repositories
       * it sees (github.com/settings/installations/<id>): signed in only, null when unknown.
       */
      installationUrl: string | null;
      app: { name: string; htmlUrl: string } | null;
      repo: string | null;
      /** Several private repositories: the owner picks one (POST /api/setup/repo). */
      repoCandidates: string[];
      /** Public repositories the app was given: refused, the memory must be private. */
      publicRepos: string[];
      /** The owner's copy of the project, linked for one-click updates ("owner/name"). */
      codeRepo: string | null;
      error: SetupError | null;
    };

export interface MemoryEntry {
  path: string;
  title: string | null;
  /** The first line of its Status section, for a project. */
  status: string | null;
  bytes: number;
  entries: number;
  updated: string | null;
  updatedBy: string | null;
  protected: boolean;
}

export interface ProjectCard {
  path: string;
  version: string | null;
  title: string;
  status: string | null;
  summary: string | null;
  next: Array<{ line: number; text: string }>;
  open: number;
  updated: string | null;
}

export type HealthIssue =
  | { kind: "contextLarge"; path: string; percent: number }
  | { kind: "noteLarge"; path: string; kb: number }
  | { kind: "noSummary"; path: string }
  | { kind: "stale"; path: string; days: number }
  | { kind: "untitled"; path: string; count: number }
  | { kind: "brokenLink"; path: string; target: string }
  | { kind: "indexFull"; count: number; limit: number };

export interface Today {
  proposals: number;
  projects: ProjectCard[];
  contextBytes: number;
  contextPercent: number;
  issues: HealthIssue[];
}

export interface MemoryIndex {
  commit: string;
  proposals: number;
  /** proposte.md, or proposals.md for an English memory. */
  proposalsFile: string;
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

export interface CommitDetail extends Change {
  parent: string | null;
  files: Array<{ path: string; status: string; previous: string | null; patch: string | null }>;
}

export interface SearchHit {
  path: string;
  title: string | null;
  score: number;
  snippet: string;
  /** Found by meaning only: none of the query's words is in it. */
  byMeaning?: boolean;
}

/** Search by meaning in Settings (GET /api/semantic, POST /api/semantic/fill). */
export interface SemanticStatus {
  state: "off" | "unavailable" | "paused" | "filling" | "ready";
  indexed: number;
  total: number;
  failedAt: string | null;
  /** The fill step just asked for failed. */
  error?: string | null;
}

export type ProposalKind = "add" | "change" | "remove";

/** A section of a note that holds lines: a group of rules ("Global rules › Answers") or any list. */
export interface RuleGroup {
  path: string;
  rules: boolean;
  /** n: the rule's number across the groups; null outside the rules. */
  items: Array<{ n: number | null; text: string }>;
}

export interface PendingProposal {
  id: string;
  date: string;
  author: string;
  kind: ProposalKind;
  /** The new line (add, change), or the line to take away (remove). */
  rule: string;
  replaces: string | null;
  target: string;
  /** add: where the line goes (the proposal's section, else the last group of the rules). */
  group: string | null;
  when: string | null;
  why: string | null;
  body: string;
  /** The rules section's title, for a file that has none yet. */
  section: string;
  /** The line as it lands where the proposal says. */
  line: string;
  /** The line among the rules (with When / Why), and in any other list or table (the text alone). */
  lines: { rules: string; other: string };
  groups: RuleGroup[];
  /** change, remove: the line found in the file; null when it is gone. */
  match: { path: string; n: number | null; text: string } | null;
  /** add: an existing rule it looks like. */
  similar: { n: number; text: string; path: string } | null;
}

export interface DecidedProposal extends Change {
  decision: "approved" | "discarded";
  rule: string;
  reason: string | null;
}

export interface Proposals {
  proposalsFile: string;
  pending: PendingProposal[];
  decided: DecidedProposal[];
  globalGroups: RuleGroup[];
}

export interface Connection {
  id: string;
  /** An app connected with OAuth, or a token the owner created for a cloud agent. */
  kind: "oauth" | "token";
  label: string;
  clientName: string;
  /** What its consent granted: writing, or reading only. */
  canWrite: boolean;
  /** What it may do now (never more than its consent): write, propose or read. */
  mode: "write" | "propose" | "read";
  /** The folders it sees ("" for notes outside folders); null: every note. */
  folders: string[] | null;
  createdAt: string;
  lastUsed: string | null;
  activity: number[];
  /** Its chats in the same 14 days (tool calls with no gap over half an hour), and what they did. */
  chats: { chats: number; loaded: number; first: number; saved: number };
  /** When a chat last loaded the memory (memory_context). */
  lastLoaded: string | null;
}

export interface Connections {
  mcpUrl: string;
  connections: Connection[];
}

export interface Settings {
  protectedPaths: string[];
  blockSensitive: boolean;
  /** Search by meaning (Workers AI): on until the owner turns it off. */
  semanticSearch: boolean;
  /** The size per note in bytes: past it a note needs care ("warn") or assistants' writes are refused ("refuse"). */
  noteSizeLimit: number;
  noteSizeMode: "warn" | "refuse";
  source: "saved" | "default";
  repo: string;
  branch: string;
  lastChange: Change | null;
  /** How the server reaches GitHub: the wizard's app (renews itself) or a personal token. */
  access: { kind: "token" } | { kind: "app"; name: string; htmlUrl: string };
  /** Expiry of the personal token (manual setup only). */
  tokenExpiresAt: string | null;
  sensitiveExceptions: Change[];
}

/** A release newer than the running version (GET /api/version). */
export interface Release {
  version: string;
  /** Release day, YYYY-MM-DD. */
  date: string;
  /** The release page on GitHub. */
  url: string;
  /** What changed, in the interface language (English when it has no translation). */
  notes: string[];
  /** A security fix: shown prominently. */
  security: boolean;
  /** Steps to do by hand: when set, neither this release nor a later one can be installed with one click. */
  manual: string | null;
}

/**
 * How this installation updates:
 * - "app": the GitHub App sees the owner's copy of the project, one click updates it;
 * - "enable": it doesn't yet, a one-time step on GitHub (enableUrl) adds the copy to the app;
 * - "terminal": manual setup (no GitHub App), updates run with `npm run update`.
 */
export type UpdateMode = "app" | "enable" | "terminal";

/** GET /api/version and POST /api/version/check: the running version and the newer ones. */
export interface VersionStatus {
  current: string;
  latest: string | null;
  behind: boolean;
  /** Only releases newer than the running one, newest first. */
  releases: Release[];
  /** One of those releases is a security fix. */
  security: boolean;
  checkedAt: string | null;
  /** The last look at the list of versions failed. */
  checkFailed: boolean;
  updates: {
    mode: UpdateMode;
    /** The owner's copy of the project ("owner/name"), when the app sees it. */
    repo: string | null;
    /** GitHub's page for the app's installation (mode "enable"). */
    enableUrl: string | null;
    /** The Worker's name, to find it in Cloudflare's dashboard (null when unknown). */
    worker: string | null;
  };
  /** An update was pushed to the copy and the running version is still older. */
  pending: { target: string; commit: string; since: string } | null;
}

/** POST /api/update: the commit pushed to the copy, or nothing to change. */
export type UpdateResult =
  | { ok: true; upToDate: true }
  | { ok: true; upToDate?: undefined; target: string; commit: string; changed: number; removed: number };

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
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      credentials: "same-origin",
      headers: body === undefined ? { "X-OAM-Lang": getLang() } : { "Content-Type": "application/json", "X-OAM-Lang": getLang() },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    // No answer at all (offline, server unreachable): the browser's own words ("Failed to fetch") mean nothing to the owner.
    if ((error as Error).name === "AbortError") throw error;
    throw new ApiError(0, t("app.error.offline"), {});
  }
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const error = new ApiError(response.status, String(data.error ?? t("app.error.status", { status: response.status })), data);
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

/** Puts a fresh answer in the cache, for a POST that returns what the GET of `url` would. */
export function setCached(url: string, data: unknown): void {
  const entry = cache.get(url) ?? { loading: false, stale: false };
  entry.data = data;
  entry.error = undefined;
  entry.stale = false;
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

// ---- version and updates ------------------------------------------------------------

export const VERSION_URL = "/api/version";

/** POST /api/version/check: looks for a new version now (the server allows it once a minute) and caches the answer. */
export async function checkVersion(): Promise<VersionStatus> {
  const data = await request<VersionStatus>("POST", "/api/version/check");
  setCached(VERSION_URL, data);
  return data;
}

/** GET /api/version, bypassing the cache, then cached. */
export async function refreshVersion(): Promise<VersionStatus> {
  const data = await request<VersionStatus>("GET", VERSION_URL);
  setCached(VERSION_URL, data);
  return data;
}

/** POST /api/update: writes that release into the owner's copy of the project; Cloudflare then publishes it. */
export function startUpdate(version: string): Promise<UpdateResult> {
  return request<UpdateResult>("POST", "/api/update", { version });
}

/** POST /api/setup/recheck: the server looks at the GitHub App's installation (and the repositories it sees) again. */
export function recheckInstallation(installationId: number | null): Promise<SetupStatus> {
  return request<SetupStatus>("POST", "/api/setup/recheck", installationId === null ? undefined : { installationId });
}
