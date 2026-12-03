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

export interface WriteResult {
  version: string | null;
  commit: string;
}

/** The part of KVNamespace the store uses, so tests can pass a Map-backed fake. */
export interface CacheKV {
  get(key: string, type: "json"): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface StoreOptions {
  repo: string;
  branch: string;
  token: string;
  cache?: CacheKV;
  fetch?: (input: string, init?: RequestInit) => Promise<Response>;
}

/** The file changed (or appeared) since the caller read it. */
export class ConflictError extends MemoryError {
  override name = "ConflictError";
}

const API = "https://api.github.com";
const SNAPSHOT_TTL_SECONDS = 7 * 24 * 3600;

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
  #snapshot: Snapshot | undefined;

  constructor(options: StoreOptions) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(options.repo)) throw new Error('MEMORY_REPO must look like "owner/name".');
    if (!options.token) throw new Error("GITHUB_TOKEN is not set.");
    this.repo = options.repo;
    this.branch = options.branch || "main";
    this.#token = options.token;
    this.#cache = options.cache;
    this.#fetch = options.fetch ?? ((input, init) => fetch(input, init));
  }

  // ---- reads ---------------------------------------------------------------

  async snapshot(): Promise<Snapshot> {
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
    const snapshot: Snapshot = { commit, files };
    await this.#cachePut(snapshot);
    return (this.#snapshot = snapshot);
  }

  async read(path: string): Promise<MemoryFile | undefined> {
    return (await this.snapshot()).files[path];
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

  async history(path: string | undefined, limit: number): Promise<CommitInfo[]> {
    const query = new URLSearchParams({ sha: this.branch, per_page: String(limit) });
    if (path) query.set("path", path);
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
    options: { message: string; author: CommitAuthor },
  ): Promise<WriteResult & { created: boolean }> {
    for (let attempt = 1; ; attempt++) {
      const current = await this.read(path);
      const next = current ? `${current.content.replace(/\s+$/, "")}\n\n${block}\n` : `${block}\n`;
      try {
        const result = await this.put(path, next, { ...options, version: current?.version });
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
    const parents = commit.parents ?? [];
    if (parents.length !== 1 || parents[0]!.sha !== base.commit) {
      this.#snapshot = undefined;
      return;
    }
    const files = { ...base.files };
    if (file) files[path] = file;
    else delete files[path];
    const next: Snapshot = { commit: commit.sha, files };
    this.#snapshot = next;
    await this.#cachePut(next);
  }

  #cacheKey(commit: string): string {
    return `memory-snapshot:v1:${this.repo}:${commit}`;
  }

  async #cacheGet(commit: string): Promise<Snapshot | undefined> {
    if (!this.#cache) return undefined;
    try {
      const value = (await this.#cache.get(this.#cacheKey(commit), "json")) as Snapshot | null;
      return value && value.commit === commit && typeof value.files === "object" ? value : undefined;
    } catch {
      return undefined;
    }
  }

  async #cachePut(snapshot: Snapshot): Promise<void> {
    try {
      await this.#cache?.put(this.#cacheKey(snapshot.commit), JSON.stringify(snapshot), {
        expirationTtl: SNAPSHOT_TTL_SECONDS,
      });
    } catch (error) {
      console.warn("Could not cache the memory snapshot", error);
    }
  }

  #request(path: string, init: RequestInit = {}, accept = "application/vnd.github+json"): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${this.#token}`);
    headers.set("Accept", accept);
    headers.set("X-GitHub-Api-Version", "2022-11-28");
    headers.set("User-Agent", "one-ai-memory");
    return this.#fetch(`${API}/repos/${this.repo}${path}`, { ...init, headers });
  }

  async #fail(response: Response, action: string): Promise<never> {
    const detail = await errorMessage(response);
    const suffix = detail ? `: ${detail}` : "";
    switch (response.status) {
      case 401:
        throw new MemoryError(`GitHub rejected the server's token while trying to ${action}. GITHUB_TOKEN may be expired or revoked.`);
      case 403:
      case 429:
        throw new MemoryError(
          `GitHub refused to ${action} (${response.status}${suffix}). The token may lack Contents access to ${this.repo}, or a rate limit was hit.`,
        );
      case 404:
        throw new MemoryError(
          `GitHub found nothing while trying to ${action}. Check MEMORY_REPO (${this.repo}) and MEMORY_BRANCH (${this.branch}).`,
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
