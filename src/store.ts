/**
 * The memory lives in a private GitHub repository as Markdown files.
 *
 * Reads use a snapshot of the whole repository at the branch's latest commit:
 * one small request for the commit id, then the snapshot from the KV cache or,
 * on a miss, one tarball download (so even a large memory stays far below the
 * Workers subrequest limit). A note is written through GitHub's Contents API,
 * which turns every change into a commit and refuses to overwrite a file whose
 * version (blob sha) is not the one the caller read; several notes that change
 * together go in one commit through the Git Data API, so none is ever left
 * half done.
 */

import { fromUtf8, gitBlobSha, toBase64, utf8 } from "./bytes.ts";
import { ConflictError, HttpError, MemoryError } from "./errors.ts";
import { type CommitAuthor, encodePath, GITHUB_API, type GithubFetch, githubHeaders, globalFetch } from "./github.ts";
import { assertSize, MAX_FILE_BYTES } from "./guard.ts";
import type { CacheKV } from "./kv.ts";
import { readTarGz } from "./tar.ts";
import { eolOf } from "./text.ts";

export interface MemoryFile {
  content: string;
  /** Git blob sha of the file: pass it back to change or delete the file. */
  version: string;
}

export interface Snapshot {
  commit: string;
  files: Record<string, MemoryFile>;
  /** Notes that are there and aren't read: too large, or links to other files. Nothing may be written in their place. */
  unread: string[];
  /** When this server first saw the commit (ISO time): about when the memory last changed. Missing when cached by an earlier version. */
  at?: string;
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
  /** The note's new version. */
  version: string;
  commit: string;
}

/** One note of a commit: its new content, or null to delete it. */
export interface NoteChange {
  path: string;
  content: string | null;
  /** The version that was read; none for a note that must not exist yet. */
  version?: string;
}

export interface CommitOptions {
  message: string;
  author: CommitAuthor;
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
  fetch?: GithubFetch;
  /** How the server reaches GitHub, for error messages that point to the right place: the GitHub App (default) or GITHUB_TOKEN. */
  access?: "app" | "token";
  /** Called after every successful write (the search index follows the memory). */
  onChange?: () => void;
}

const SNAPSHOT_TTL_SECONDS = 7 * 24 * 3600;
/** How often a write starts again when someone else wrote to the repository meanwhile. */
const WRITE_ATTEMPTS = 3;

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
  readonly #fetch: GithubFetch;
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
    this.#fetch = options.fetch ?? globalFetch;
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
    const unread: string[] = [];
    for (const entry of await readTarGz(response.body)) {
      const path = entry.path.split("/").slice(1).join("/"); // drop GitHub's "<owner>-<repo>-<sha>/" folder
      if (!/\.md$/i.test(path) || path.split("/").some((segment) => segment.startsWith("."))) continue;
      if (entry.link || entry.bytes.byteLength > MAX_FILE_BYTES) unread.push(path);
      else files[path] = { content: fromUtf8(entry.bytes), version: await gitBlobSha(entry.bytes) };
    }
    const snapshot: Snapshot = { commit, files, unread, at: new Date().toISOString() };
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
      const response = await this.#call(`${GITHUB_API}/graphql`, {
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

  /** The last commit of the branch, as GitHub answers: 409 for a repository without any. */
  async #head(): Promise<Response> {
    const response = await this.#request(`/commits/${encodeURIComponent(this.branch)}`, {}, "application/vnd.github.sha");
    if (response.status === 422) throw this.#missing("read the latest commit"); // no branch has this name
    return response;
  }

  async headCommit(): Promise<string> {
    const response = await this.#head();
    if (response.status === 409) {
      throw new MemoryError(
        `The memory repository ${this.repo} is empty. Create a first commit on "${this.branch}" (for example a context.md file).`,
        new HttpError(409, "memoryEmpty", { repo: this.repo }),
      );
    }
    if (!response.ok) return this.#fail(response, "read the latest commit");
    const sha = (await response.text()).trim();
    if (!/^[0-9a-f]{40,64}$/.test(sha)) throw new Error("Unexpected answer from GitHub for the latest commit.");
    return sha;
  }

  /** True for a repository without any commit yet (as just created on github.com). */
  async isEmpty(): Promise<boolean> {
    const response = await this.#head();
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
    if (response.status === 404 || response.status === 422) throw new MemoryError(`Change ${sha.slice(0, 7)} not found.`, new HttpError(404, "changeMissing"));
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
  async put(path: string, content: string, options: CommitOptions & { version?: string }): Promise<WriteResult> {
    assertSize(content);
    const result = await this.#write("PUT", path, options.version, { message: options.message, content: toBase64(utf8(content)), author: options.author });
    if (!result) {
      throw new ConflictError(
        options.version
          ? `"${path}" changed since you read it (another assistant may have updated it). ` +
              "Read it again with memory_read, merge your change into the new content and retry with the new version."
          : `"${path}" already exists. Read it with memory_read and pass its version to replace it, or use memory_append.`,
      );
    }
    const version = result.body.content?.sha ?? (await gitBlobSha(utf8(content)));
    await this.#advance(result.base, result.body.commit, { [path]: { content, version } });
    return { version, commit: result.body.commit.sha };
  }

  async remove(path: string, options: CommitOptions & { version: string }): Promise<{ commit: string }> {
    const result = await this.#write("DELETE", path, options.version, { message: options.message, author: options.author });
    if (!result) throw new ConflictError(`"${path}" changed since you read it. Read it again before deleting it.`);
    await this.#advance(result.base, result.body.commit, { [path]: null });
    return { commit: result.body.commit.sha };
  }

  /** Appends a block at the end of the file (creating it if needed), starting again on concurrent edits. */
  async append(
    path: string,
    block: string,
    options: CommitOptions & { check?: (next: string, before: string | undefined) => void },
  ): Promise<WriteResult & { created: boolean }> {
    for (let attempt = 1; ; attempt++) {
      const current = await this.read(path);
      const eol = eolOf(current?.content ?? "");
      const added = block.replace(/\r?\n/g, eol);
      const next = current ? `${current.content.replace(/\s+$/, "")}${eol}${eol}${added}${eol}` : `${added}${eol}`;
      options.check?.(next, current?.content);
      try {
        const result = await this.put(path, next, { message: options.message, author: options.author, version: current?.version });
        return { ...result, created: !current };
      } catch (error) {
        if (!(error instanceof ConflictError) || attempt >= WRITE_ATTEMPTS) throw error;
        this.invalidate(); // someone else wrote in between: read the new state and try again
      }
    }
  }

  /**
   * Writes and deletes several notes in one commit: all of them, or none. A note that changed since
   * its version was read refuses the whole commit; when only other notes changed, it starts again on
   * top of them.
   */
  async commitFiles(changes: readonly NoteChange[], options: CommitOptions): Promise<{ commit: string; versions: Record<string, string | null> }> {
    for (const { content } of changes) if (content !== null) assertSize(content);
    for (let attempt = 1; ; attempt++) {
      const base = await this.snapshot();
      for (const { path } of changes) assertRead(base, path);
      const changed = changes.find(({ path, version }) => base.files[path]?.version !== version);
      if (changed) throw new ConflictError(`"${changed.path}" changed since it was read. Nothing was saved.`);
      const commit = await this.#commitOnTop(base, changes, options);
      if (commit) {
        const files: Record<string, MemoryFile | null> = {};
        for (const { path, content } of changes) files[path] = content === null ? null : { content, version: await gitBlobSha(utf8(content)) };
        await this.#advance(base, { sha: commit, parents: [{ sha: base.commit }] }, files);
        return { commit, versions: Object.fromEntries(Object.entries(files).map(([path, file]) => [path, file?.version ?? null])) };
      }
      if (attempt >= WRITE_ATTEMPTS) throw new ConflictError("The memory kept changing during the write. Nothing was saved: try again.");
      this.invalidate();
    }
  }

  /** Adds the notes that aren't there yet, and changes none of the others. In an empty repository the first one creates the branch. */
  async seed(notes: Record<string, string>, options: CommitOptions): Promise<void> {
    let missing = Object.entries(notes);
    let base: Snapshot = { commit: "", files: {}, unread: [], at: "" };
    if (await this.isEmpty()) {
      const [path, content] = missing.shift()!;
      const response = await this.#send(`/contents/${encodePath(path)}`, "PUT", { message: options.message, content: toBase64(utf8(content)), author: options.author });
      if (!response.ok) return this.#fail(response, `create ${path}`);
      const { commit } = (await response.json()) as ContentsResponse;
      await this.#advance(base, { sha: commit.sha, parents: [{ sha: "" }] }, { [path]: { content, version: await gitBlobSha(utf8(content)) } });
    }
    base = await this.snapshot();
    missing = missing.filter(([path]) => !base.files[path] && !base.unread.includes(path));
    if (missing.length) await this.commitFiles(missing.map(([path, content]) => ({ path, content })), options);
  }

  /** A commit whose only parent is the snapshot's; null when the branch is no longer there. */
  async #commitOnTop(base: Snapshot, changes: readonly NoteChange[], { message, author }: CommitOptions): Promise<string | null> {
    const action = "save the change";
    const parent = await this.#json<{ tree: { sha: string } }>(`/git/commits/${base.commit}`, action);
    const tree = changes.map(({ path, content }) => ({ path, mode: "100644", type: "blob", ...(content === null ? { sha: null } : { content }) }));
    const { sha: treeSha } = await this.#json<{ sha: string }>("/git/trees", action, "POST", { base_tree: parent.tree.sha, tree });
    const { sha } = await this.#json<{ sha: string }>("/git/commits", action, "POST", { message, tree: treeSha, parents: [base.commit], author });
    const response = await this.#send(`/git/refs/heads/${encodePath(this.branch)}`, "PATCH", { sha, force: false });
    if (response.status === 409 || response.status === 422) return null;
    if (!response.ok) return this.#fail(response, action);
    return sha;
  }

  // ---- internals -----------------------------------------------------------

  /**
   * One write through the Contents API. GitHub answers 409 both when the note changed and when the
   * branch moved under another one: null for the first, a new attempt for the second.
   */
  async #write(method: "PUT" | "DELETE", path: string, version: string | undefined, body: Record<string, unknown>): Promise<{ base: Snapshot; body: ContentsResponse } | null> {
    for (let attempt = 1; ; attempt++) {
      const base = await this.snapshot();
      assertRead(base, path);
      const response = await this.#send(`/contents/${encodePath(path)}`, method, { ...body, branch: this.branch, ...(version ? { sha: version } : {}) });
      if (response.ok) return { base, body: (await response.json()) as ContentsResponse };
      if (method === "DELETE" && response.status === 404) throw new MemoryError(`"${path}" does not exist.`, new HttpError(404, "noteMissing"));
      if (response.status !== 409 && response.status !== 422) return this.#fail(response, `${method === "PUT" ? "save" : "delete"} ${path}`);
      this.invalidate();
      if (attempt >= WRITE_ATTEMPTS || (await this.read(path))?.version !== version) return null;
    }
  }

  /**
   * After a write, derive the next snapshot from the previous one instead of
   * downloading the repository again, but only when nothing else was committed
   * in between (the new commit's single parent is the snapshot's commit).
   */
  async #advance(
    base: Snapshot,
    commit: ContentsResponse["commit"],
    changes: Record<string, MemoryFile | null>,
  ): Promise<void> {
    this.#onChange?.();
    const parents = commit.parents ?? [];
    if (parents.length !== 1 || parents[0]!.sha !== base.commit) {
      this.#snapshot = undefined;
      return;
    }
    const files = { ...base.files };
    for (const [path, file] of Object.entries(changes)) {
      if (file) files[path] = file;
      else delete files[path];
    }
    const next: Snapshot = { commit: commit.sha, files, unread: base.unread, at: new Date().toISOString() };
    this.#snapshot = next;
    await this.#cachePut(next);
  }

  #cacheKey(commit: string): string {
    return `memory-snapshot:v2:${this.repo}:${commit}`;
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

  #send(path: string, method: string, body: unknown): Promise<Response> {
    return this.#request(path, { method, body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });
  }

  /** An answer that must be there: anything else is a failure to `action`. */
  async #json<T>(path: string, action: string, method = "GET", body?: unknown): Promise<T> {
    const response = body === undefined ? await this.#request(path) : await this.#send(path, method, body);
    if (!response.ok) return this.#fail(response, action);
    return (await response.json()) as T;
  }

  #request(path: string, init: RequestInit = {}, accept = "application/vnd.github+json"): Promise<Response> {
    return this.#call(`${GITHUB_API}/repos/${this.repo}${path}`, init, accept);
  }

  async #call(url: string, init: RequestInit = {}, accept = "application/vnd.github+json"): Promise<Response> {
    const headers = githubHeaders(this.#token, { ...Object.fromEntries(new Headers(init.headers)), Accept: accept });
    const response = await this.#fetch(url, { ...init, headers });
    const expiration = response.headers.get("github-authentication-token-expiration");
    if (expiration) this.tokenExpiration = expiration;
    return response;
  }

  #missing(action: string): MemoryError {
    return new MemoryError(
      this.#access === "app"
        ? `GitHub found nothing while trying to ${action}. The repository ${this.repo} (branch ${this.branch}) may have been renamed, deleted, or removed from the GitHub App's installation.`
        : `GitHub found nothing while trying to ${action}. Check MEMORY_REPO (${this.repo}) and MEMORY_BRANCH (${this.branch}).`,
      new HttpError(503, "memoryMissing", { repo: this.repo, branch: this.branch }),
    );
  }

  async #fail(response: Response, action: string): Promise<never> {
    const detail = await errorMessage(response);
    const suffix = detail ? `: ${detail}` : "";
    const app = this.#access === "app";
    const refused = new HttpError(503, app ? "githubRefused" : "githubTokenRefused");
    switch (response.status) {
      case 401:
        throw new MemoryError(
          app
            ? `GitHub rejected the server's access while trying to ${action}. The GitHub App may have been suspended, uninstalled or deleted: see https://github.com/settings/installations.`
            : `GitHub rejected the server's token while trying to ${action}. GITHUB_TOKEN may be expired or revoked.`,
          refused,
        );
      case 403:
      case 429:
        throw new MemoryError(
          app
            ? `GitHub refused to ${action} (${response.status}${suffix}). The GitHub App may no longer have access to ${this.repo} (see https://github.com/settings/installations), or a rate limit was hit.`
            : `GitHub refused to ${action} (${response.status}${suffix}). The token may lack Contents access to ${this.repo}, or a rate limit was hit.`,
          response.status === 429 || /rate limit/i.test(detail) ? new HttpError(503, "githubBusy") : refused,
        );
      case 404:
        throw this.#missing(action);
      default:
        throw new Error(`GitHub error ${response.status} while trying to ${action}${suffix}`);
    }
  }
}

/** Refuses a change to a note the server hasn't read: it would write over words nobody here has seen. */
function assertRead({ unread }: Snapshot, path: string): void {
  if (!unread.includes(path)) return;
  throw new MemoryError(
    `"${path}" is in the repository, but this server doesn't read it: it is over ${MAX_FILE_BYTES / 1000} KB, or a link to another file. Nothing was saved: only the user can change it, on GitHub.`,
    new HttpError(409, "noteUnread", { path }),
  );
}

async function errorMessage(response: Response): Promise<string> {
  const text = await response.text().catch(() => "");
  try {
    return String((JSON.parse(text) as { message?: unknown }).message ?? "");
  } catch {
    return text.slice(0, 200);
  }
}
