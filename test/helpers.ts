/**
 * Test doubles: a tar builder, an in-memory GitHub (the memory repository, the
 * GitHub App, the owner's copies of the project with the git data API, and any
 * other address such as version.json and release bundles) and a Map-backed KV.
 */

import { fromBase64, fromUtf8, gitBlobSha, toBase64, utf8 } from "../src/bytes.ts";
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
  /** Values written as bytes (the semantic index). */
  readonly binary = new Map<string, ArrayBuffer>();
  /** The expirationTtl of each key's last write. */
  readonly ttls = new Map<string, number | undefined>();
  puts = 0;
  get(key: string, type: "json"): Promise<unknown>;
  get(key: string, type: "arrayBuffer"): Promise<ArrayBuffer | null>;
  async get(key: string, type: "json" | "arrayBuffer"): Promise<unknown> {
    if (type === "arrayBuffer") {
      const bytes = this.binary.get(key);
      return bytes ? bytes.slice(0) : null;
    }
    const value = this.data.get(key);
    return value === undefined ? null : JSON.parse(value);
  }
  async put(key: string, value: string | ArrayBuffer, options?: { expirationTtl?: number }): Promise<void> {
    this.puts++;
    if (typeof value === "string") {
      this.data.set(key, value);
      this.binary.delete(key);
    } else {
      this.binary.set(key, value.slice(0));
      this.data.delete(key);
    }
    this.ttls.set(key, options?.expirationTtl);
  }
  async delete(key: string): Promise<void> {
    this.data.delete(key);
    this.binary.delete(key);
  }
}

// ---- search by meaning --------------------------------------------------------------------------

/** Words the fake embedder treats as one, so tests and the demo can find a note by meaning. */
const SYNONYMS: Record<string, string> = {
  automobile: "car",
  vehicle: "car",
  macchina: "car",
  auto: "car",
  instrument: "guitar",
  chitarra: "guitar",
  strumento: "guitar",
  accordatore: "tuner",
  tuning: "tuner",
  watering: "water",
  acqua: "water",
  annaffiare: "water",
  plants: "plant",
  piante: "plant",
  houseplants: "plant",
  delay: "latency",
  ritardo: "latency",
  lag: "latency",
};

/**
 * A stand-in for Workers AI's bge-m3 in tests and the demo: each word (folded, its
 * synonym if it has one) adds to one of 1,024 dimensions, so texts that share words
 * or synonyms point the same way. `calls` counts the texts it embedded.
 */
export function fakeEmbedder(): { embed: (texts: string[]) => Promise<number[][]>; calls: string[][] } {
  const calls: string[][] = [];
  const embed = async (texts: string[]) => {
    calls.push(texts);
    return texts.map((text) => {
      const vector = new Array<number>(1024).fill(0);
      for (const raw of text.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
        if (raw.length < 3) continue;
        const word = SYNONYMS[raw] ?? raw;
        let hash = 2166136261;
        for (let i = 0; i < word.length; i++) hash = Math.imul(hash ^ word.charCodeAt(i), 16777619) >>> 0;
        vector[hash % 1024]! += 1;
        vector[(hash >>> 10) % 1024]! -= 0.5; // signs on both sides, like a real embedding
      }
      return vector;
    });
  };
  return { embed, calls };
}

// ---- GitHub -------------------------------------------------------------------

export interface FakeCommit {
  sha: string;
  parent: string | null;
  message: string;
  author: { name: string; email: string };
  date: string;
  changed: string[];
  /** Every file as it was right after this commit. */
  files: Map<string, Uint8Array>;
}

/** A unified diff of two texts, in hunks with three lines of context, like GitHub's. */
function patchOf(before: string, after: string): string {
  const a = before ? before.split("\n") : [];
  const b = after ? after.split("\n") : [];
  const lcs = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) lcs[i]![j] = a[i] === b[j] ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
  // Every line with its 0-based position in the old and the new text.
  const ops: Array<{ line: string; old: number; new: number }> = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) ops.push({ line: ` ${a[i]}`, old: i++, new: j++ });
    else if (i < a.length && (j === b.length || lcs[i + 1]![j]! >= lcs[i]![j + 1]!)) ops.push({ line: `-${a[i]}`, old: i++, new: j });
    else ops.push({ line: `+${b[j]}`, old: i, new: j++ });
  }
  const CONTEXT = 3;
  const changed = ops.flatMap((op, k) => (op.line[0] === " " ? [] : [k]));
  const out: string[] = [];
  for (let c = 0; c < changed.length; ) {
    const start = Math.max(0, changed[c]! - CONTEXT);
    let end = changed[c]! + CONTEXT;
    while (c + 1 < changed.length && changed[c + 1]! - CONTEXT <= end + 1) end = changed[++c]! + CONTEXT;
    c++;
    const hunk = ops.slice(start, Math.min(ops.length, end + 1));
    const olds = hunk.filter((op) => op.line[0] !== "+").length;
    const news = hunk.filter((op) => op.line[0] !== "-").length;
    out.push(`@@ -${olds ? hunk[0]!.old + 1 : hunk[0]!.old},${olds} +${news ? hunk[0]!.new + 1 : hunk[0]!.new},${news} @@`, ...hunk.map((op) => op.line));
  }
  return out.join("\n");
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

let counter = 0;
const newSha = () => (++counter).toString(16).padStart(40, "0");

/** The GitHub App side, for the setup wizard: manifest conversion, installations, tokens. */
export interface FakeApp {
  /** Private key handed out by the manifest conversion (PKCS#1 PEM, like GitHub). */
  pem: string;
  /** Checks the app JWTs. */
  publicKey: CryptoKey;
  clientId: string;
  owner: { id: number; login: string; type: string };
  installations: Map<
    number,
    {
      accountId: number;
      accountLogin: string;
      repos: Array<{ full_name: string; private: boolean; default_branch: string }>;
      /** "all" when installed on every repository of the account (default "selected"). */
      selection?: "all" | "selected";
    }
  >;
  /** Installation whose repositories GET /installation/repositories lists (the last one given a token). */
  active?: number;
  tokensIssued: number;
  /** What each token was asked for: the repositories (null: all of the installation's) and the permissions. */
  scopes?: Array<{ repositories: string[] | null; permissions: Record<string, string> }>;
  /** GitHub refuses new tokens (the app was suspended or uninstalled). */
  refuseTokens?: boolean;
  /** Repositories per page of GET /installation/repositories (default: all on one page). */
  pageSize?: number;
}

function fromBase64Url(text: string): Uint8Array {
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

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
  /** Set by tests of the setup wizard. */
  app: FakeApp | undefined;
  /** The owner's copies of the project, by full name ("me/one-ai-memory"). */
  readonly copies = new Map<string, FakeCodeRepo>();
  /** Any other address (version.json, release bundles): what it answers. */
  readonly web = new Map<string, { status?: number; body: string | Uint8Array }>();
  /** Requests to those addresses, in order. */
  readonly webCalls: string[] = [];

  addCopy(copy: FakeCodeRepo): FakeCodeRepo {
    this.copies.set(copy.fullName, copy);
    return copy;
  }

  async #checkJwt(request: Request): Promise<boolean> {
    const app = this.app;
    const jwt = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
    if (!app || !jwt) return false;
    const [header, payload, signature] = jwt.split(".");
    if (!header || !payload || !signature) return false;
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      app.publicKey,
      fromBase64Url(signature),
      utf8(`${header}.${payload}`),
    );
    const claims = JSON.parse(fromUtf8(fromBase64Url(payload))) as { iss?: string; exp?: number };
    return valid && claims.iss === app.clientId && (claims.exp ?? 0) * 1000 > Date.now();
  }

  async #handleApp(request: Request, url: URL): Promise<Response | null> {
    const app = this.app;
    if (!app) return null;
    if (request.method === "POST" && /^\/app-manifests\/[\w-]+\/conversions$/.test(url.pathname)) {
      this.calls.push("POST /app-manifests");
      const slug = `one-ai-memory-${app.owner.login.toLowerCase()}`;
      return json(201, {
        id: 1001,
        slug,
        name: slug,
        html_url: `https://github.com/apps/${slug}`,
        client_id: app.clientId,
        client_secret: "app-secret",
        webhook_secret: null,
        pem: app.pem,
        owner: app.owner,
      });
    }
    const describe = (id: number, found: { accountId: number; accountLogin: string; selection?: string }) => ({
      id,
      account: { id: found.accountId, login: found.accountLogin },
      repository_selection: found.selection ?? "selected",
    });
    if (url.pathname === "/app" && request.method === "GET") {
      if (!(await this.#checkJwt(request))) return json(401, { message: "Integration not found" });
      return json(200, { id: 1001, slug: `one-ai-memory-${app.owner.login.toLowerCase()}` });
    }
    if (url.pathname === "/app/installations" && request.method === "GET") {
      if (!(await this.#checkJwt(request))) return json(401, { message: "A JSON web token could not be decoded" });
      this.calls.push("GET /app/installations");
      return json(200, [...app.installations].map(([id, found]) => describe(id, found)));
    }
    const installation = /^\/app\/installations\/(\d+)(\/access_tokens)?$/.exec(url.pathname);
    if (installation) {
      if (!(await this.#checkJwt(request))) return json(401, { message: "A JSON web token could not be decoded" });
      const id = Number(installation[1]);
      const found = app.installations.get(id);
      if (!found) return json(404, { message: "Not Found" });
      if (installation[2] && request.method === "POST") {
        this.calls.push("POST /access_tokens");
        if (app.refuseTokens) return json(403, { message: "This installation has been suspended" });
        const body = (await request.json().catch(() => ({}))) as { repositories?: string[]; permissions?: Record<string, string> };
        const names = found.repos.map((r) => r.full_name.split("/")[1]);
        if (body.repositories?.some((name) => !names.includes(name))) return json(422, { message: "There is at least one repository that does not exist or is not accessible" });
        (app.scopes ??= []).push({ repositories: body.repositories ?? null, permissions: body.permissions ?? {} });
        app.tokensIssued++;
        app.active = id;
        return json(201, { token: this.token, expires_at: new Date(Date.now() + 3600_000).toISOString() });
      }
      if (!installation[2] && request.method === "GET") return json(200, describe(id, found));
    }
    if (url.pathname === "/installation/repositories" && request.method === "GET") {
      if (request.headers.get("authorization") !== `Bearer ${this.token}`) return json(401, { message: "Bad credentials" });
      this.calls.push("GET /installation/repositories");
      const repos = app.installations.get(app.active ?? -1)?.repos ?? [];
      const size = app.pageSize ?? Math.max(1, repos.length);
      const page = Number(url.searchParams.get("page") ?? 1);
      const answer = json(200, { total_count: repos.length, repositories: repos.slice((page - 1) * size, page * size) });
      if (page * size < repos.length) {
        answer.headers.set("Link", `<https://api.github.com/installation/repositories?per_page=${size}&page=${page + 1}>; rel="next"`);
      }
      return answer;
    }
    return null;
  }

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
      files: new Map(this.files),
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
    const page = this.web.get(url.href);
    if (page) {
      this.webCalls.push(`${request.method} ${url.href}`);
      return new Response(page.body, { status: page.status ?? 200 });
    }
    if (url.origin === "https://api.github.com") {
      const answer = await this.#handleApp(request, url);
      if (answer) return answer;
      const copy = [...this.copies.values()].find((c) => url.pathname === `/repos/${c.fullName}` || url.pathname.startsWith(`/repos/${c.fullName}/`));
      if (copy) {
        if (request.headers.get("authorization") !== `Bearer ${this.token}`) return json(401, { message: "Bad credentials" });
        return copy.handle(request, url, url.pathname.slice(`/repos/${copy.fullName}`.length));
      }
    }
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
      const page = Number(url.searchParams.get("page") ?? 1);
      const list = this.commits.filter((c) => !path || c.changed.includes(path)).slice((page - 1) * limit, page * limit);
      return json(
        200,
        list.map((c) => ({ sha: c.sha, commit: { message: c.message, author: { ...c.author, date: c.date } } })),
      );
    }
    if (request.method === "GET" && route.startsWith("/commits/")) {
      const commit = this.commits.find((c) => c.sha === route.slice("/commits/".length));
      if (!commit) return json(422, { message: "No commit found for SHA" });
      const parent = this.commits.find((c) => c.sha === commit.parent);
      const text = (bytes: Uint8Array | undefined) => (bytes ? fromUtf8(bytes) : "");
      return json(200, {
        sha: commit.sha,
        commit: { message: commit.message, author: { ...commit.author, date: commit.date } },
        parents: parent ? [{ sha: parent.sha }] : [],
        files: commit.changed.map((path) => {
          const before = parent?.files.get(path);
          const after = commit.files.get(path);
          return { filename: path, status: !before ? "added" : !after ? "removed" : "modified", patch: patchOf(text(before), text(after)) };
        }),
      });
    }
    if (request.method === "GET" && route.startsWith("/contents/")) {
      const path = route.slice("/contents/".length).split("/").map(decodeURIComponent).join("/");
      const commit = this.commits.find((c) => c.sha === url.searchParams.get("ref"));
      const bytes = commit?.files.get(path);
      return bytes ? new Response(bytes, { status: 200 }) : json(404, { message: "Not Found" });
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

// ---- the owner's copy of the project ---------------------------------------------------

async function sha1Hex(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-1", utf8(text)));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

type Tree = Map<string, { mode: string; sha: string }>;

export interface FakeGitCommit {
  sha: string;
  tree: string;
  parents: string[];
  message: string;
  author: { name: string; email: string } | null;
}

/**
 * A repository behind GitHub's git data API (branches, recursive trees, blobs,
 * new trees, commits, fast-forward ref updates) and the contents API: the copy
 * of the project the Deploy button makes, that one-click updates commit to.
 */
export class FakeCodeRepo {
  readonly blobs = new Map<string, Uint8Array>();
  readonly trees = new Map<string, Tree>();
  readonly commits = new Map<string, FakeGitCommit>();
  readonly branches = new Map<string, string>();
  readonly calls: string[] = [];
  /** The entries of every POST /git/trees, in order. */
  readonly treeWrites: Array<Array<{ path: string; mode: string; content?: string; sha?: string | null }>> = [];
  /** Runs before each ref update is applied: someone else may push in between. */
  beforeRefUpdate: (() => Promise<void>) | undefined;
  /** Recursive tree listings say they were truncated (a huge repository). */
  truncated = false;
  /** The branch only takes pull requests: ref updates are refused, as GitHub does for a protected branch. */
  protectedBranch = false;
  #counter = 0;

  readonly fullName: string;
  readonly branch: string;

  constructor(fullName: string, branch = "main") {
    this.fullName = fullName;
    this.branch = branch;
  }

  /** A copy with these files in one commit, like the Deploy button's "source repo import". */
  static async create(fullName: string, files: Record<string, string | Uint8Array>, modes: Record<string, string> = {}): Promise<FakeCodeRepo> {
    const repo = new FakeCodeRepo(fullName);
    const tree: Tree = new Map();
    for (const [path, content] of Object.entries(files)) {
      tree.set(path, { mode: modes[path] ?? "100644", sha: await repo.#blob(typeof content === "string" ? utf8(content) : content) });
    }
    const commit = await repo.#commit(await repo.#tree(tree), [], "source repo import", null);
    repo.branches.set(repo.branch, commit);
    return repo;
  }

  get head(): string {
    return this.branches.get(this.branch)!;
  }

  headCommit(): FakeGitCommit {
    return this.commits.get(this.head)!;
  }

  /** The files at the branch's head. */
  files(): Map<string, Uint8Array> {
    const tree = this.trees.get(this.headCommit().tree)!;
    return new Map([...tree].map(([path, entry]) => [path, this.blobs.get(entry.sha)!]));
  }

  text(path: string): string | undefined {
    const bytes = this.files().get(path);
    return bytes && fromUtf8(bytes);
  }

  mode(path: string): string | undefined {
    return this.trees.get(this.headCommit().tree)!.get(path)?.mode;
  }

  /** Someone else pushes to the branch (null deletes a file). */
  async push(changes: Record<string, string | Uint8Array | null>, message = "Someone else's change"): Promise<string> {
    const tree: Tree = new Map(this.trees.get(this.headCommit().tree)!);
    for (const [path, content] of Object.entries(changes)) {
      if (content === null) tree.delete(path);
      else tree.set(path, { mode: tree.get(path)?.mode ?? "100644", sha: await this.#blob(typeof content === "string" ? utf8(content) : content) });
    }
    const commit = await this.#commit(await this.#tree(tree), [this.head], message, { name: "someone", email: "someone@example.com" });
    this.branches.set(this.branch, commit);
    return commit;
  }

  async #blob(bytes: Uint8Array): Promise<string> {
    const sha = await gitBlobSha(bytes);
    this.blobs.set(sha, bytes);
    return sha;
  }

  async #tree(tree: Tree): Promise<string> {
    const listing = [...tree].sort(([a], [b]) => a.localeCompare(b)).map(([path, e]) => `${e.mode} ${path} ${e.sha}`);
    const sha = await sha1Hex(listing.join("\n"));
    this.trees.set(sha, tree);
    return sha;
  }

  async #commit(tree: string, parents: string[], message: string, author: FakeGitCommit["author"]): Promise<string> {
    const sha = await sha1Hex(JSON.stringify({ tree, parents, message, n: ++this.#counter }));
    this.commits.set(sha, { sha, tree, parents, message, author });
    return sha;
  }

  #descends(sha: string, ancestor: string): boolean {
    const queue = [sha];
    for (let seen = 0; queue.length && seen < 10_000; seen++) {
      const next = queue.shift()!;
      if (next === ancestor) return true;
      queue.push(...(this.commits.get(next)?.parents ?? []));
    }
    return false;
  }

  async handle(request: Request, url: URL, route: string): Promise<Response> {
    this.calls.push(`${request.method} ${route}`);
    const method = request.method;
    if (method === "GET" && route === "") return json(200, { full_name: this.fullName, private: true, default_branch: this.branch });
    if (method === "GET" && route.startsWith("/contents/")) {
      const path = route.slice("/contents/".length).split("/").map(decodeURIComponent).join("/");
      const ref = url.searchParams.get("ref") ?? this.branch;
      const commit = this.commits.get(this.branches.get(ref) ?? ref);
      const entry = commit && this.trees.get(commit.tree)!.get(path);
      if (!entry) return json(404, { message: "Not Found" });
      const bytes = this.blobs.get(entry.sha)!;
      if ((request.headers.get("accept") ?? "").includes("raw")) return new Response(bytes, { status: 200 });
      return json(200, { type: "file", path, sha: entry.sha, encoding: "base64", content: toBase64(bytes) });
    }
    const branch = /^\/branches\/(.+)$/.exec(route);
    if (method === "GET" && branch) {
      const sha = this.branches.get(decodeURIComponent(branch[1]!));
      if (!sha) return json(404, { message: "Branch not found" });
      return json(200, { name: branch[1], commit: { sha, commit: { tree: { sha: this.commits.get(sha)!.tree } } } });
    }
    const treeRead = /^\/git\/trees\/([0-9a-f]{40})$/.exec(route);
    if (method === "GET" && treeRead) {
      const tree = this.trees.get(treeRead[1]!);
      if (!tree) return json(404, { message: "Not Found" });
      const folders = new Set<string>();
      for (const path of tree.keys()) {
        const parts = path.split("/");
        for (let i = 1; i < parts.length; i++) folders.add(parts.slice(0, i).join("/"));
      }
      const entries = [
        ...[...folders].map((path) => ({ path, mode: "040000", type: "tree", sha: "f".repeat(40) })),
        ...[...tree].map(([path, e]) => ({ path, mode: e.mode, type: "blob", sha: e.sha, size: this.blobs.get(e.sha)!.length })),
      ];
      return json(200, { sha: treeRead[1], tree: entries, truncated: this.truncated });
    }
    const blobRead = /^\/git\/blobs\/([0-9a-f]{40})$/.exec(route);
    if (method === "GET" && blobRead) {
      const bytes = this.blobs.get(blobRead[1]!);
      if (!bytes) return json(404, { message: "Not Found" });
      // GitHub wraps the base64 every 60 characters.
      const content = toBase64(bytes).replace(/.{60}/g, "$&\n");
      return json(200, { sha: blobRead[1], size: bytes.length, encoding: "base64", content });
    }
    if (method === "POST" && route === "/git/blobs") {
      const body = (await request.json()) as { content: string; encoding: string };
      if (body.encoding !== "base64") return json(422, { message: "Unsupported encoding" });
      return json(201, { sha: await this.#blob(fromBase64(body.content)) });
    }
    if (method === "POST" && route === "/git/trees") {
      const body = (await request.json()) as {
        base_tree?: string;
        tree: Array<{ path: string; mode: string; type: string; content?: string; sha?: string | null }>;
      };
      const base = body.base_tree ? this.trees.get(body.base_tree) : new Map();
      if (!base) return json(422, { message: "base_tree is not a valid tree" });
      this.treeWrites.push(body.tree);
      const tree: Tree = new Map(base);
      for (const entry of body.tree) {
        if (entry.type !== "blob" || !["100644", "100755"].includes(entry.mode)) return json(422, { message: `Invalid entry ${entry.path}` });
        if (entry.sha === null) tree.delete(entry.path);
        else if (entry.content !== undefined) tree.set(entry.path, { mode: entry.mode, sha: await this.#blob(utf8(entry.content)) });
        else if (entry.sha && this.blobs.has(entry.sha)) tree.set(entry.path, { mode: entry.mode, sha: entry.sha });
        else return json(422, { message: `tree.sha ${entry.sha} is not a valid blob` });
      }
      return json(201, { sha: await this.#tree(tree) });
    }
    if (method === "POST" && route === "/git/commits") {
      const body = (await request.json()) as { message: string; tree: string; parents: string[]; author?: { name: string; email: string } };
      if (!this.trees.has(body.tree) || body.parents.some((p) => !this.commits.has(p))) return json(422, { message: "Invalid tree or parents" });
      return json(201, { sha: await this.#commit(body.tree, body.parents, body.message, body.author ?? null) });
    }
    const ref = /^\/git\/refs\/heads\/(.+)$/.exec(route);
    if (method === "PATCH" && ref) {
      const name = decodeURIComponent(ref[1]!);
      const body = (await request.json()) as { sha: string; force?: boolean };
      await this.beforeRefUpdate?.();
      if (this.protectedBranch) return json(422, { message: `Protected branch update failed for refs/heads/${name}.` });
      const current = this.branches.get(name);
      if (!current || !this.commits.has(body.sha)) return json(422, { message: "Reference does not exist" });
      if (!body.force && !this.#descends(body.sha, current)) return json(422, { message: "Update is not a fast forward" });
      this.branches.set(name, body.sha);
      return json(200, { ref: `refs/heads/${name}`, object: { sha: body.sha, type: "commit" } });
    }
    return json(404, { message: `No fake for ${method} ${route}` });
  }
}
