/** The owner's copy of the project on GitHub: each call within a time limit, each failure in the owner's words. */

import { fromBase64, toBase64 } from "../bytes.ts";
import { HttpError } from "../errors.ts";
import { type CommitAuthor, encodePath, GITHUB_API, type GithubFetch, githubHeaders } from "../github.ts";
import { type BundleFile, textOf } from "./bundle.ts";

export const GITHUB_TIMEOUT_MS = 15_000;

export const isTimeout = (error: unknown): boolean => error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");

/** A file of the commit to make: with its text, with the sha of a blob GitHub already has, or deleted (null). */
export interface TreeEntry {
  path: string;
  mode: string;
  type: "blob";
  content?: string;
  sha?: string | null;
}

/** The files of a commit, by path. */
export type CopyFiles = ReadonlyMap<string, { mode: string; sha: string }>;

interface Answer {
  status: number;
  ok: boolean;
  text: string;
}

const isSha = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{40,64}$/.test(value);

export class CopyRepo {
  readonly repo: string;
  readonly branch: string;
  readonly #token: string;
  readonly #fetch: GithubFetch;
  /** Texts read so far, by sha: a second try doesn't ask for them again. */
  readonly #texts = new Map<string, string | null>();

  constructor(options: { repo: string; branch: string; token: string; fetch: GithubFetch }) {
    this.repo = options.repo;
    this.branch = options.branch;
    this.#token = options.token;
    this.#fetch = options.fetch;
  }

  /** The branch's last commit and its tree; null when the branch is gone (renamed or deleted). */
  async head(): Promise<{ commit: string; tree: string } | null> {
    const response = await this.#call("GET", `/branches/${encodePath(this.branch)}`);
    if (response.status === 404) return null;
    const { commit } = this.#answer<{ commit?: { sha?: unknown; commit?: { tree?: { sha?: unknown } } } }>(response, `read the branch ${this.branch}`);
    const tree = commit?.commit?.tree?.sha;
    if (!isSha(commit?.sha) || !isSha(tree)) throw new Error("Unexpected answer from GitHub for the branch.");
    return { commit: commit.sha, tree };
  }

  async files(tree: string): Promise<CopyFiles> {
    const listing = this.#answer<{ tree?: Array<{ path?: string; mode?: string; type?: string; sha?: string }>; truncated?: boolean }>(
      await this.#call("GET", `/git/trees/${tree}?recursive=1`),
      "read the files",
    );
    if (listing.truncated) throw new HttpError(413, "updateTreeTooBig");
    const files = new Map<string, { mode: string; sha: string }>();
    for (const { type, path, mode, sha } of listing.tree ?? []) {
      if (type === "blob" && path && mode && sha) files.set(path, { mode, sha });
    }
    return files;
  }

  /** A file's text, by its blob's sha; null when it isn't text. */
  async textOf(sha: string, name: string): Promise<string | null> {
    const known = this.#texts.get(sha);
    if (known !== undefined) return known;
    const blob = this.#answer<{ content?: string; encoding?: string }>(await this.#call("GET", `/git/blobs/${sha}`), `read ${name}`);
    const text = blob.encoding === "base64" && blob.content !== undefined ? textOf(fromBase64(blob.content)) : null;
    this.#texts.set(sha, text);
    return text;
  }

  /** Uploads a binary file. false when GitHub, which hashes what it received, doesn't find the file the bundle describes. */
  async upload(file: BundleFile): Promise<boolean> {
    const blob = this.#answer<{ sha?: unknown }>(
      await this.#call("POST", "/git/blobs", { content: toBase64(file.bytes), encoding: "base64" }),
      `upload ${file.path}`,
    );
    return blob.sha === file.sha;
  }

  /** A commit on top of `parent`; the branch doesn't point to it yet. */
  async commit(parent: { commit: string; tree: string }, entries: TreeEntry[], options: { message: string; author: CommitAuthor }): Promise<string> {
    const tree = this.#answer<{ sha?: unknown }>(await this.#call("POST", "/git/trees", { base_tree: parent.tree, tree: entries }), "write the files");
    if (!isSha(tree.sha)) throw new Error("Unexpected answer from GitHub for the new tree.");
    const commit = this.#answer<{ sha?: unknown }>(
      await this.#call("POST", "/git/commits", { message: options.message, tree: tree.sha, parents: [parent.commit], author: options.author }),
      "commit the update",
    );
    if (!isSha(commit.sha)) throw new Error("Unexpected answer from GitHub for the new commit.");
    return commit.sha;
  }

  /** Moves the branch forward to a commit. "behind": someone pushed in between, so it wouldn't be forward any more. */
  async moveTo(commit: string): Promise<"moved" | "behind" | "gone"> {
    const moved = await this.#call("PATCH", `/git/refs/heads/${encodePath(this.branch)}`, { sha: commit, force: false });
    if (moved.ok) return "moved";
    if ((moved.status === 409 || moved.status === 422) && /fast.?forward/i.test(moved.text)) return "behind";
    if (moved.status === 404 || /reference does not exist/i.test(moved.text)) return "gone";
    if ([403, 409, 422].includes(moved.status) && /protected|rule/i.test(moved.text)) {
      console.warn(`Update: ${this.branch} is protected in ${this.repo}: ${moved.text.slice(0, 300)}`);
      throw new HttpError(409, "updateProtected", { repo: this.repo, branch: this.branch });
    }
    return this.#refused(moved, `move ${this.branch}`);
  }

  /** The repository's default branch now; null when GitHub doesn't say. */
  async defaultBranch(): Promise<string | null> {
    const info = await this.#call("GET", "");
    try {
      const { default_branch: name } = (info.ok ? JSON.parse(info.text) : {}) as { default_branch?: unknown };
      return typeof name === "string" && name ? name : null;
    } catch {
      return null;
    }
  }

  async #call(method: string, path: string, body?: unknown): Promise<Answer> {
    try {
      const response = await this.#fetch(`${GITHUB_API}/repos/${this.repo}${path}`, {
        method,
        headers: githubHeaders(this.#token, body === undefined ? {} : { "Content-Type": "application/json" }),
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
      });
      return { status: response.status, ok: response.ok, text: await response.text() };
    } catch (error) {
      if (!isTimeout(error)) throw error;
      console.warn(`Update: GitHub took too long for ${method} ${path} in ${this.repo}`);
      throw new HttpError(504, "updateTimeout");
    }
  }

  #refused(response: Answer, action: string): never {
    const detail = response.text.slice(0, 300);
    if ([401, 403, 404, 409, 422].includes(response.status)) {
      console.warn(`Update: GitHub refused to ${action} in ${this.repo} (${response.status}): ${detail}`);
      throw new HttpError(502, "updateRefused", { repo: this.repo });
    }
    throw new Error(`GitHub error ${response.status} while trying to ${action} in ${this.repo}: ${detail}`);
  }

  #answer<T>(response: Answer, action: string): T {
    if (!response.ok) return this.#refused(response, action);
    try {
      return JSON.parse(response.text) as T;
    } catch {
      throw new Error(`Unexpected answer from GitHub while trying to ${action} in ${this.repo}.`);
    }
  }
}
