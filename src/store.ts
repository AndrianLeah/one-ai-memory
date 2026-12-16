/**
 * The memory lives in a private GitHub repository as Markdown files.
 *
 * Reads use a snapshot of the whole repository at the branch's latest commit:
 * one small request for the commit id, then the snapshot from the KV cache or,
 * on a miss, one tarball download (so even a large memory stays far below the
 * Workers subrequest limit). Writes go through GitHub's Contents API, which
 * turns every change into a commit and refuses to overwrite a file whose
 * version (blob sha) is not the one the caller read.
 */

import { fromUtf8, gitBlobSha, toBase64, utf8 } from "./bytes.ts";
import { assertSize, MAX_FILE_BYTES, MemoryError } from "./guard.ts";
import { readTarGz } from "./tar.ts";

export interface MemoryFile {
  content: string;
  /** Git blob sha of the file: pass it back to change or delete the file. */
  version: string;
}

export interface Snapshot {
  commit: string;
  files: Record<string, MemoryFile>;
  /** When this server first saw the commit (ISO time): about when the memory last changed. Missing when cached by an earlier version. */
  at?: string;
}

export interface CommitAuthor {
  name: string;
  email: string;
}

export interface CommitInfo {
  sha: string;
  date: string;
  author: string;
  message: string;
}

/** A file one commit touched, with GitHub's unified diff (none for a diff too large to show). */
export interface CommitFile {
  path: string;
  status: "added" | "modified" | "removed" | "renamed" | string;
  /** For a renamed file: its path before. */
  previous: string | null;
  patch: string | null;
}

export interface CommitDetail extends CommitInfo {
  parent: string | null;
  files: CommitFile[];
}

export interface WriteResult {
  version: string | null;
  commit: string;
}

/** The part of KVNamespace the store uses, so tests can pass a Map-backed fake. */
export interface CacheKV {
  get(key: string, type: "json"): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

/** The part of KVNamespace the web interface uses (settings, sessions, usage). */
export interface AppKV extends CacheKV {
  delete(key: string): Promise<void>;
}

/** The last commit that touched a file. */
export interface FileChange {
  date: string;
  author: string;
}

export interface StoreOptions {
  repo: string;
  branch: string;
  token: string;
  cache?: CacheKV;
  fetch?: (input: string, init?: RequestInit) => Promise<Response>;
  /** How the server reaches GitHub, for error messages that point to the right place: the GitHub App (default) or GITHUB_TOKEN. */
  access?: "app" | "token";
  /** Called after every successful write (the search index follows the memory). */
  onChange?: () => void;
}

/** The file changed (or appeared) since the caller read it. */
export class ConflictError extends MemoryError {
  override name = "ConflictError";
}

const API = "https://api.github.com";
const SNAPSHOT_TTL_SECONDS = 7 * 24 * 3600;

/**
 * The last snapshots this isolate cached, by their KV key: a request in a warm isolate
 * finds the memory here instead of parsing it again from KV, which cost every request a
 * few milliseconds of CPU. Safe because a commit's files never change and the store never
 * edits a snapshot in place (a write derives a new one). Only in front of the KV cache, so
 * a store without one still reads GitHub every time.
 */
const recentSnapshots = new Map<string, Snapshot>();
const RECENT_SNAPSHOTS = 2;

function keepRecent(key: string, snapshot: Snapshot): void {
  recentSnapshots.delete(key);
  recentSnapshots.set(key, snapshot);
  for (const old of recentSnapshots.keys()) {
    if (recentSnapshots.size <= RECENT_SNAPSHOTS) break;
    recentSnapshots.delete(old);
  }
}
const CHANGES_PER_QUERY = 200;

interface ContentsResponse {
  content?: { sha?: string } | null;
  commit: { sha: string; parents?: Array<{ sha: string }> };
}

export class GitHubStore {
  readonly repo: string;
  readonly branch: string;
  readonly #token: string;
  readonly #cache: CacheKV | undefined;
  readonly #fetch: (input: string, init?: RequestInit) => Promise<Response>;
  readonly #access: "app" | "token";
  readonly #onChange: (() => void) | undefined;
  #snapshot: Snapshot | undefined;
  #used = false;
  /** When GITHUB_TOKEN expires, as GitHub reports it on every answer ("2026-12-15 00:00:00 UTC"). */
  tokenExpiration: string | undefined;

  constructor(options: StoreOptions) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(options.repo)) throw new Error('MEMORY_REPO must look like "owner/name".');
    if (!options.token) throw new Error("GITHUB_TOKEN is not set.");
    this.repo = options.repo;
    this.branch = options.branch || "main";
    this.#token = options.token;
    this.#cache = options.cache;
    this.#fetch = options.fetch ?? ((input, init) => fetch(input, init));
    this.#access = options.access ?? "app";
    this.#onChange = options.onChange;
  }

  /** Whether this store read the memory (a request that did can check the search index cheaply). */
  get used(): boolean {
    return this.#used;
  }

  // ---- reads ---------------------------------------------------------------

  async snapshot(): Promise<Snapshot> {
    this.#used = true;
    if (this.#snapshot) return this.#snapshot;
    const commit = await this.headCommit();
    const cached = await this.#cacheGet(commit);
    if (cached) return (this.#snapshot = cached);

    const response = await this.#request(`/tarball/${commit}`);
    if (!response.ok || !response.body) return this.#fail(response, "download the memory");
    const files: Record<string, MemoryFile> = {};
    for (const entry of await readTarGz(response.body)) {
      const path = entry.path.split("/").slice(1).join("/"); // drop GitHub's "<owner>-<repo>-<sha>/" folder
      if (!/\.md$/i.test(path) || entry.bytes.byteLength > MAX_FILE_BYTES) continue;
      if (path.split("/").some((segment) => segment.startsWith("."))) continue;
      files[path] = { content: fromUtf8(entry.bytes), version: await gitBlobSha(entry.bytes) };
    }
    const snapshot: Snapshot = { commit, files, at: new Date().toISOString() };
    await this.#cachePut(snapshot);
    return (this.#snapshot = snapshot);
  }

  async read(path: string): Promise<MemoryFile | undefined> {
    return (await this.snapshot()).files[path];
  }

  /** Forgets the snapshot, so the next read sees changes made meanwhile by someone else. */
  invalidate(): void {
    this.#snapshot = undefined;
  }

  /**
   * When each file last changed and who changed it: one GraphQL request per
   * 200 files, cached by commit. Best effort: an empty result on failure.
   */
  async lastChanges(): Promise<Record<string, FileChange>> {
    const { commit, files } = await this.snapshot();
    const key = `memory-changes:v1:${this.repo}:${commit}`;
    try {
      const cached = (await this.#cache?.get(key, "json")) as Record<string, FileChange> | null | undefined;
      if (cached && typeof cached === "object") return cached;
    } catch {
      // a broken cache entry is rebuilt below
    }
    const [owner, name] = this.repo.split("/");
    const paths = Object.keys(files).sort();
    const changes: Record<string, FileChange> = {};
    for (let start = 0; start < paths.length; start += CHANGES_PER_QUERY) {
      const chunk = paths.slice(start, start + CHANGES_PER_QUERY);
      const fields = chunk
        .map((path, i) => `f${i}: history(first: 1, path: ${JSON.stringify(path)}) { nodes { committedDate author { name } } }`)
        .join(" ");
      const query = `query($owner: String!, $name: String!, $ref: String!) { repository(owner: $owner, name: $name) { object(expression: $ref) { ... on Commit { ${fields} } } } }`;
      const response = await this.#call(`${API}/graphql`, {
        method: "POST",
        body: JSON.stringify({ query, variables: { owner, name, ref: commit } }),
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) return changes;
      type Node = { committedDate?: string; author?: { name?: string } | null };
      const body = (await response.json().catch(() => ({}))) as {
        data?: { repository?: { object?: Record<string, { nodes?: Node[] } | undefined> | null } | null };
      };
      const object = body.data?.repository?.object;
      if (!object) return changes;
      chunk.forEach((path, i) => {
        const node = object[`f${i}`]?.nodes?.[0];
        if (node?.committedDate) changes[path] = { date: node.committedDate, author: node.author?.name ?? "" };
      });
    }
    try {
      await this.#cache?.put(key, JSON.stringify(changes), { expirationTtl: SNAPSHOT_TTL_SECONDS });
    } catch (error) {
      console.warn("Could not cache the file dates", error);
    }
    return changes;
  }

  async headCommit(): Promise<string> {
    const response = await this.#request(`/commits/${encodeURIComponent(this.branch)}`, {}, "application/vnd.github.sha");
    if (response.status === 409) {
      throw new MemoryError(
        `The memory repository ${this.repo} is empty. Create a first commit on "${this.branch}" (for example a context.md file).`,
      );
    }
    if (!response.ok) return this.#fail(response, "read the latest commit");
    const sha = (await response.text()).trim();
    if (!/^[0-9a-f]{40,64}$/.test(sha)) throw new Error("Unexpected answer from GitHub for the latest commit.");
    return sha;
  }

  /** True for a repository without any commit yet (as just created on github.com). */
  async isEmpty(): Promise<boolean> {
    const response = await this.#request(`/commits/${encodeURIComponent(this.branch)}`, {}, "application/vnd.github.sha");
    if (response.status === 409) return true;
    if (!response.ok) return this.#fail(response, "read the latest commit");
    return false;
  }

  async history(path: string | undefined, limit: number, page = 1): Promise<CommitInfo[]> {
    const query = new URLSearchParams({ sha: this.branch, per_page: String(limit) });
    if (path) query.set("path", path);
    if (page > 1) query.set("page", String(page));
    const response = await this.#request(`/commits?${query}`);
    if (response.status === 409) return [];
    if (!response.ok) return this.#fail(response, "read the history");
    const commits = (await response.json()) as Array<{
      sha: string;
      commit: { message: string; author?: { name?: string; date?: string } | null };
    }>;
    return commits.map((c) => ({
      sha: c.sha,
      date: c.commit.author?.date ?? "",
      author: c.commit.author?.name ?? "",
      message: c.commit.message,
    }));
  }

  /** One commit, with the files it changed and their diffs. */
  async commit(sha: string): Promise<CommitDetail> {
    const response = await this.#request(`/commits/${encodeURIComponent(sha)}`);
    if (response.status === 404 || response.status === 422) throw new MemoryError(`Change ${sha.slice(0, 7)} not found.`);
    if (!response.ok) return this.#fail(response, "read a change");
    const body = (await response.json()) as {
      sha: string;
      commit: { message: string; author?: { name?: string; date?: string } | null };
      parents?: Array<{ sha: string }>;
      files?: Array<{ filename: string; status: string; previous_filename?: string; patch?: string }>;
    };
    return {
      sha: body.sha,
      date: body.commit.author?.date ?? "",
      author: body.commit.author?.name ?? "",
      message: body.commit.message,
      parent: body.parents?.[0]?.sha ?? null,
      files: (body.files ?? []).map((f) => ({ path: f.filename, status: f.status, previous: f.previous_filename ?? null, patch: f.patch ?? null })),
    };
  }

  /** A file as it was at a commit; null when it did not exist there. */
  async readAt(path: string, ref: string): Promise<string | null> {
    const response = await this.#request(`/contents/${encodePath(path)}?ref=${encodeURIComponent(ref)}`, {}, "application/vnd.github.raw+json");
    if (response.status === 404) return null;
    if (!response.ok) return this.#fail(response, "read an earlier version");
    return fromUtf8(new Uint8Array(await response.arrayBuffer()));
  }

  // ---- writes --------------------------------------------------------------

  /** Creates the file (no version) or replaces it (version = the one that was read). */
  async put(
    path: string,
    content: string,
    options: { version?: string; message: string; author: CommitAuthor },
  ): Promise<WriteResult> {
    assertSize(content);
    const base = await this.snapshot();
    const body: Record<string, unknown> = {
      message: options.message,
      content: toBase64(utf8(content)),
      branch: this.branch,
      author: options.author,
    };
    if (options.version) body.sha = options.version;
    const response = await this.#request(`/contents/${encodePath(path)}`, {
      method: "PUT",
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    });
    if (response.status === 409 || response.status === 422) {
      const detail = await errorMessage(response);
      if (!options.version && /sha/i.test(detail)) {
        throw new ConflictError(
          `"${path}" already exists. Read it with memory_read and pass its version to replace it, or use memory_append.`,
        );
      }
      throw new ConflictError(
        `"${path}" changed since you read it (another assistant may have updated it). ` +
          "Read it again with memory_read, merge your change into the new content and retry with the new version.",
      );
    }
    if (!response.ok) return this.#fail(response, `save ${path}`);
    const result = (await response.json()) as ContentsResponse;
    const version = result.content?.sha ?? (await gitBlobSha(utf8(content)));
    await this.#advance(base, result.commit, path, { content, version });
    return { version, commit: result.commit.sha };
  }

  /** Appends a block at the end of the file (creating it if needed), retrying on concurrent edits. */
  async append(
    path: string,
    block: string,
    options: { message: string; author: CommitAuthor; check?: (next: string, before: string | undefined) => void },
  ): Promise<WriteResult & { created: boolean }> {
    for (let attempt = 1; ; attempt++) {
      const current = await this.read(path);
      const next = current ? `${current.content.replace(/\s+$/, "")}\n\n${block}\n` : `${block}\n`;
      options.check?.(next, current?.content);
      try {
        const result = await this.put(path, next, { message: options.message, author: options.author, version: current?.version });
        return { ...result, created: !current };
      } catch (error) {
        if (!(error instanceof ConflictError) || attempt >= 3) throw error;
        this.#snapshot = undefined; // someone else wrote in between: read the new state and try again
      }
    }
  }

  async remove(path: string, options: { version: string; message: string; author: CommitAuthor }): Promise<WriteResult> {
    const base = await this.snapshot();
    const response = await this.#request(`/contents/${encodePath(path)}`, {
      method: "DELETE",
      body: JSON.stringify({ message: options.message, sha: options.version, branch: this.branch, author: options.author }),
      headers: { "Content-Type": "application/json" },
    });
    if (response.status === 404) throw new MemoryError(`"${path}" does not exist.`);
    if (response.status === 409 || response.status === 422) {
      throw new ConflictError(`"${path}" changed since you read it. Read it again before deleting it.`);
    }
    if (!response.ok) return this.#fail(response, `delete ${path}`);
    const result = (await response.json()) as ContentsResponse;
    await this.#advance(base, result.commit, path, null);
    return { version: null, commit: result.commit.sha };
  }

  // ---- internals -----------------------------------------------------------

  /**
   * After a write, derive the next snapshot from the previous one instead of
   * downloading the repository again, but only when nothing else was committed
   * in between (the new commit's single parent is the snapshot's commit).
   */
  async #advance(
    base: Snapshot,
    commit: ContentsResponse["commit"],
    path: string,
    file: MemoryFile | null,
  ): Promise<void> {
    this.#onChange?.();
    const parents = commit.parents ?? [];
    if (parents.length !== 1 || parents[0]!.sha !== base.commit) {
      this.#snapshot = undefined;
      return;
    }
    const files = { ...base.files };
    if (file) files[path] = file;
    else delete files[path];
    const next: Snapshot = { commit: commit.sha, files, at: new Date().toISOString() };
    this.#snapshot = next;
    await this.#cachePut(next);
  }

  #cacheKey(commit: string): string {
    return `memory-snapshot:v1:${this.repo}:${commit}`;
  }

  async #cacheGet(commit: string): Promise<Snapshot | undefined> {
    if (!this.#cache) return undefined;
    const key = this.#cacheKey(commit);
    const recent = recentSnapshots.get(key);
    if (recent) return recent;
    try {
      const value = (await this.#cache.get(key, "json")) as Snapshot | null;
      if (!value || value.commit !== commit || typeof value.files !== "object") return undefined;
      keepRecent(key, value);
      return value;
    } catch {
      return undefined;
    }
  }

  async #cachePut(snapshot: Snapshot): Promise<void> {
    if (!this.#cache) return;
    const key = this.#cacheKey(snapshot.commit);
    keepRecent(key, snapshot);
    try {
      await this.#cache.put(key, JSON.stringify(snapshot), { expirationTtl: SNAPSHOT_TTL_SECONDS });
    } catch (error) {
      console.warn("Could not cache the memory snapshot", error);
    }
  }

  #request(path: string, init: RequestInit = {}, accept = "application/vnd.github+json"): Promise<Response> {
    return this.#call(`${API}/repos/${this.repo}${path}`, init, accept);
  }

  async #call(url: string, init: RequestInit = {}, accept = "application/vnd.github+json"): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${this.#token}`);
    headers.set("Accept", accept);
    headers.set("X-GitHub-Api-Version", "2022-11-28");
    headers.set("User-Agent", "one-ai-memory");
    const response = await this.#fetch(url, { ...init, headers });
    const expiration = response.headers.get("github-authentication-token-expiration");
    if (expiration) this.tokenExpiration = expiration;
    return response;
  }

  async #fail(response: Response, action: string): Promise<never> {
    const detail = await errorMessage(response);
    const suffix = detail ? `: ${detail}` : "";
    const app = this.#access === "app";
    switch (response.status) {
      case 401:
        throw new MemoryError(
          app
            ? `GitHub rejected the server's access while trying to ${action}. The GitHub App may have been suspended, uninstalled or deleted: see https://github.com/settings/installations.`
            : `GitHub rejected the server's token while trying to ${action}. GITHUB_TOKEN may be expired or revoked.`,
        );
      case 403:
      case 429:
        throw new MemoryError(
          app
            ? `GitHub refused to ${action} (${response.status}${suffix}). The GitHub App may no longer have access to ${this.repo} (see https://github.com/settings/installations), or a rate limit was hit.`
            : `GitHub refused to ${action} (${response.status}${suffix}). The token may lack Contents access to ${this.repo}, or a rate limit was hit.`,
        );
      case 404:
        throw new MemoryError(
          app
            ? `GitHub found nothing while trying to ${action}. The repository ${this.repo} (branch ${this.branch}) may have been renamed, deleted, or removed from the GitHub App's installation.`
            : `GitHub found nothing while trying to ${action}. Check MEMORY_REPO (${this.repo}) and MEMORY_BRANCH (${this.branch}).`,
        );
      default:
        throw new Error(`GitHub error ${response.status} while trying to ${action}${suffix}`);
    }
  }
}

function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

async function errorMessage(response: Response): Promise<string> {
  const text = await response.text().catch(() => "");
  try {
    return String((JSON.parse(text) as { message?: unknown }).message ?? "");
  } catch {
    return text.slice(0, 200);
  }
}
