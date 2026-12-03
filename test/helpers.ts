/** Test doubles: a tar builder, an in-memory GitHub repository and a Map-backed KV. */

import { fromBase64, fromUtf8, gitBlobSha, utf8 } from "../src/bytes.ts";
import type { AppKV } from "../src/store.ts";

// ---- tar ----------------------------------------------------------------------

function writeField(block: Uint8Array, offset: number, length: number, text: string): void {
  const bytes = utf8(text).subarray(0, length);
  block.set(bytes, offset);
}

function tarHeader(name: string, size: number, type: string): Uint8Array {
  const h = new Uint8Array(512);
  writeField(h, 0, 100, name);
  writeField(h, 100, 8, "0000644\0");
  writeField(h, 108, 8, "0000000\0");
  writeField(h, 116, 8, "0000000\0");
  writeField(h, 124, 12, `${size.toString(8).padStart(11, "0")}\0`);
  writeField(h, 136, 12, "00000000000\0");
  writeField(h, 148, 8, "        ");
  writeField(h, 156, 1, type);
  writeField(h, 257, 6, "ustar\0");
  writeField(h, 263, 2, "00");
  const sum = h.reduce((a, b) => a + b, 0);
  writeField(h, 148, 8, `${sum.toString(8).padStart(6, "0")}\0 `);
  return h;
}

function paxRecord(key: string, value: string): Uint8Array {
  const rest = utf8(` ${key}=${value}\n`).length;
  let length = rest + String(rest).length;
  if (String(length).length !== String(rest).length) length = rest + String(length).length;
  return utf8(`${length} ${key}=${value}\n`);
}

function padded(data: Uint8Array): Uint8Array {
  const out = new Uint8Array(Math.ceil(data.length / 512) * 512);
  out.set(data);
  return out;
}

export function buildTar(files: Array<{ path: string; bytes: Uint8Array }>, comment?: string): Uint8Array {
  const parts: Uint8Array[] = [];
  if (comment) {
    const record = paxRecord("comment", comment);
    parts.push(tarHeader("pax_global_header", record.length, "g"), padded(record));
  }
  for (const file of files) {
    let name = file.path;
    if (utf8(file.path).length > 100) {
      const record = paxRecord("path", file.path);
      parts.push(tarHeader("PaxHeader", record.length, "x"), padded(record));
      name = file.path.slice(0, 90);
    }
    parts.push(tarHeader(name, file.bytes.length, "0"), padded(file.bytes));
  }
  parts.push(new Uint8Array(1024));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

export async function gzip(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// ---- KV -----------------------------------------------------------------------

export class FakeKV implements AppKV {
  readonly data = new Map<string, string>();
  puts = 0;
  async get(key: string, _type: "json"): Promise<unknown> {
    const value = this.data.get(key);
    return value === undefined ? null : JSON.parse(value);
  }
  async put(key: string, value: string): Promise<void> {
    this.puts++;
    this.data.set(key, value);
  }
  async delete(key: string): Promise<void> {
    this.data.delete(key);
  }
}

// ---- GitHub -------------------------------------------------------------------

export interface FakeCommit {
  sha: string;
  parent: string | null;
  message: string;
  author: { name: string; email: string };
  date: string;
  changed: string[];
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

let counter = 0;
const newSha = () => (++counter).toString(16).padStart(40, "0");

/** Implements the handful of GitHub REST endpoints the store uses, on an in-memory repository. */
export class FakeGitHub {
  readonly repo = "me/memory";
  readonly token = "test-token";
  readonly files = new Map<string, Uint8Array>();
  readonly commits: FakeCommit[] = [];
  readonly calls: string[] = [];
  /** Date given to the next commits. */
  now = "2026-12-03T10:00:00Z";
  /** Sent back like GitHub does for tokens that expire. */
  tokenExpiration: string | undefined;

  constructor(initial: Record<string, string> = {}) {
    const paths = Object.keys(initial);
    for (const path of paths) this.files.set(path, utf8(initial[path]!));
    if (paths.length) this.#commit("Initial memory", { name: "me", email: "me@example.com" }, paths);
  }

  get head(): string | undefined {
    return this.commits[0]?.sha;
  }

  text(path: string): string | undefined {
    const bytes = this.files.get(path);
    return bytes && fromUtf8(bytes);
  }

  /** A change made by someone else (another assistant, or the user on github.com). */
  externalEdit(path: string, content: string, message = "External edit", author = "someone"): void {
    this.files.set(path, utf8(content));
    this.#commit(message, { name: author, email: "x@example.com" }, [path]);
  }

  #commit(message: string, author: { name: string; email: string }, changed: string[]): FakeCommit {
    const commit: FakeCommit = {
      sha: newSha(),
      parent: this.head ?? null,
      message,
      author,
      date: this.now,
      changed,
    };
    this.commits.unshift(commit);
    return commit;
  }

  count(prefix: string): number {
    return this.calls.filter((c) => c.startsWith(prefix)).length;
  }

  fetch = async (input: string, init?: RequestInit): Promise<Response> => {
    const response = await this.#handle(input, init);
    if (this.tokenExpiration) response.headers.set("github-authentication-token-expiration", this.tokenExpiration);
    return response;
  };

  async #handle(input: string, init?: RequestInit): Promise<Response> {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const base = `/repos/${this.repo}`;
    if (url.href === "https://api.github.com/graphql" && request.method === "POST") {
      if (request.headers.get("authorization") !== `Bearer ${this.token}`) return json(401, { message: "Bad credentials" });
      this.calls.push("POST /graphql");
      const { query } = (await request.json()) as { query: string };
      const object: Record<string, unknown> = {};
      for (const match of query.matchAll(/(f\d+): history\(first: 1, path: ("(?:[^"\\]|\\.)*")\)/g)) {
        const path = JSON.parse(match[2]!) as string;
        const last = this.commits.find((c) => c.changed.includes(path));
        object[match[1]!] = { nodes: last ? [{ committedDate: last.date, author: { name: last.author.name } }] : [] };
      }
      return json(200, { data: { repository: { object } } });
    }
    if (url.origin !== "https://api.github.com" || !url.pathname.startsWith(base)) return json(404, { message: "Not Found" });
    if (request.headers.get("authorization") !== `Bearer ${this.token}`) return json(401, { message: "Bad credentials" });
    const route = url.pathname.slice(base.length);
    this.calls.push(`${request.method} ${route}`);

    if (request.method === "GET" && route === "/commits/main") {
      if (!this.head) return json(409, { message: "Git Repository is empty." });
      return new Response(this.head, { status: 200 });
    }
    if (request.method === "GET" && route.startsWith("/tarball/")) {
      const sha = route.slice("/tarball/".length);
      if (sha !== this.head) return json(404, { message: "Not Found" });
      const folder = `me-memory-${sha.slice(0, 7)}`;
      const entries = [...this.files].map(([path, bytes]) => ({ path: `${folder}/${path}`, bytes }));
      entries.push({ path: `${folder}/notes.txt`, bytes: utf8("not markdown") });
      entries.push({ path: `${folder}/.github/secret.md`, bytes: utf8("hidden") });
      return new Response(await gzip(buildTar(entries, sha)), { status: 200 });
    }
    if (request.method === "GET" && route === "/commits") {
      const path = url.searchParams.get("path");
      const limit = Number(url.searchParams.get("per_page") ?? 30);
      const list = this.commits.filter((c) => !path || c.changed.includes(path)).slice(0, limit);
      return json(
        200,
        list.map((c) => ({ sha: c.sha, commit: { message: c.message, author: { ...c.author, date: c.date } } })),
      );
    }
    if (route.startsWith("/contents/") && (request.method === "PUT" || request.method === "DELETE")) {
      const path = route.slice("/contents/".length).split("/").map(decodeURIComponent).join("/");
      const body = (await request.json()) as {
        message: string;
        content?: string;
        sha?: string;
        branch: string;
        author: { name: string; email: string };
      };
      const existing = this.files.get(path);
      const existingSha = existing && (await gitBlobSha(existing));
      if (request.method === "DELETE") {
        if (!existing) return json(404, { message: "Not Found" });
        if (body.sha !== existingSha) return json(409, { message: `${path} does not match ${body.sha}` });
        this.files.delete(path);
        const commit = this.#commit(body.message, body.author, [path]);
        return json(200, { content: null, commit: { sha: commit.sha, parents: [{ sha: commit.parent }] } });
      }
      if (existing && !body.sha) return json(422, { message: 'Invalid request.\n\n"sha" wasn\'t supplied.' });
      if (body.sha && body.sha !== existingSha) return json(409, { message: `${path} does not match ${body.sha}` });
      const bytes = fromBase64(body.content ?? "");
      this.files.set(path, bytes);
      const commit = this.#commit(body.message, body.author, [path]);
      return json(existing ? 200 : 201, {
        content: { path, sha: await gitBlobSha(bytes) },
        commit: { sha: commit.sha, parents: [{ sha: commit.parent }] },
      });
    }
    return json(404, { message: `No fake for ${request.method} ${route}` });
  }
}
