/**
 * The one-click update.
 *
 *   POST /api/update  { version }   commit that release to the owner's copy of the project
 *
 * The owner's copy of the project (the repository the Deploy button made, added
 * to the GitHub App's installation) gets the release's files in one commit on
 * its default branch; Workers Builds then rebuilds and redeploys the Worker,
 * keeping its KV data and secrets. Only managed files are written: every file of
 * the project except docs/, design/ and .github/, which are never touched in a
 * copy (the app has no workflows permission anyway). A file the owner changed is
 * replaced (GitHub keeps the old version); a file the owner added stays.
 * wrangler.jsonc keeps the copy's Worker name, OWNER_GITHUB_LOGIN, KV namespace
 * ids, routes and its own extra variables. A release that needs manual steps is
 * never installed with one click, nor jumped over.
 *
 * A release is a bundle (a GitHub Release asset) whose sha256 version.json lists:
 * a gzipped tar without a top-level folder, one-ai-memory-release.json first
 * (the version, every file's git blob sha and mode, the paths earlier releases
 * had and this one dropped), then every managed file.
 *
 * Free plan limits: at most 50 subrequests per request. An update makes about a
 * dozen (token, version list, branch, tree, bundle, wrangler.jsonc, new tree,
 * commit, ref), six more when the branch moved meanwhile, plus one per binary
 * file that changed (at most 30, across both tries). Nothing is hashed except the
 * bundle (sha256) and the merged wrangler.jsonc (git blob sha). Every call to
 * GitHub has a time limit, and every download a size limit.
 */

import { fromBase64, fromUtf8, gitBlobSha, gunzipAtMost, readAtMost, toBase64, TooLargeError, utf8 } from "./bytes.ts";
import { type Installation, installationToken, writeInstallation } from "./config.ts";
import { GithubAccessError, type GithubFetch, type InstalledRepo } from "./githubapp.ts";
import { HttpError } from "./i18n.ts";
import type { AppKV, CommitAuthor } from "./store.ts";
import { parseTar, type TarEntry } from "./tar.ts";
import { checkForUpdates, compareVersions, isVersion, type Release, VERSION, writePending } from "./version.ts";

export const RELEASE_FILE = "one-ai-memory-release.json";
/** Top-level folders never written in an owner's copy. */
const UNMANAGED = ["docs", "design", ".github"];
const MAX_BINARY_CHANGES = 30;
const MAX_BUNDLE_BYTES = 20 * 1024 * 1024;
/** Inflated, the bundle must still fit easily in a Worker's 128 MB. */
const MAX_INFLATED_BYTES = 64 * 1024 * 1024;
/** package.json and wrangler.jsonc, read to recognise a copy of the project. */
const MAX_CONTENTS_BYTES = 256_000;
const MAX_FILES = 5000;
const BUNDLE_TIMEOUT_MS = 30_000;
const GITHUB_TIMEOUT_MS = 15_000;
const API = "https://api.github.com";

// ---- paths ---------------------------------------------------------------------------

/** A relative path inside a repository: no empty, ".", ".." or ".git" segment, no backslash or control character. */
export function isSafePath(path: string): boolean {
  if (!path || path.length > 400 || path.startsWith("/") || path.includes("\\") || /[\u0000-\u001f\u007f]/.test(path)) return false;
  return path.split("/").every((segment) => segment !== "" && segment !== "." && segment !== ".." && segment.toLowerCase() !== ".git");
}

/** A file an update may write or delete in the owner's copy: never docs, design or .github (a folder, or a file by that name), whatever the case. */
export function isManagedPath(path: string): boolean {
  return isSafePath(path) && !UNMANAGED.includes(path.split("/")[0]!.toLowerCase());
}

// ---- the bundle ------------------------------------------------------------------------

export interface BundleFile {
  path: string;
  /** Git blob sha of the file, from the release json. */
  sha: string;
  mode: "100644" | "100755";
  bytes: Uint8Array;
}

export interface Bundle {
  version: string;
  files: BundleFile[];
  /** Managed paths of earlier releases that this one no longer has. */
  removed: string[];
}

/** The bundle is not the one version.json announced, or not a valid one. */
export class BundleError extends Error {
  override name = "BundleError";
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Checks a downloaded bundle against version.json (sha256), then its content:
 * the release json first, then exactly the files it lists, all at managed paths.
 */
export async function readBundle(bytes: Uint8Array, expected: Pick<Release, "version" | "sha256">): Promise<Bundle> {
  if ((await sha256Hex(bytes)) !== expected.sha256) throw new BundleError("The bundle's sha256 is not the one version.json lists.");
  return unpackBundle(bytes, expected.version);
}

/** The content of a bundle whose sha256 was already checked. */
async function unpackBundle(bytes: Uint8Array, version: string): Promise<Bundle> {
  let entries: TarEntry[];
  try {
    entries = parseTar(await gunzipAtMost(bytes, MAX_INFLATED_BYTES));
  } catch (error) {
    throw new BundleError(`The bundle is not a gzipped tar of a sensible size (${error instanceof Error ? error.message : String(error)}).`);
  }
  const [first, ...rest] = entries;
  if (first?.path !== RELEASE_FILE) throw new BundleError(`The bundle does not start with ${RELEASE_FILE}.`);
  let release: Record<string, unknown>;
  try {
    release = JSON.parse(fromUtf8(first.bytes)) as Record<string, unknown>;
  } catch {
    throw new BundleError(`${RELEASE_FILE} is not JSON.`);
  }
  if (!release || typeof release !== "object" || release.schema !== 1 || release.version !== version) {
    throw new BundleError(`${RELEASE_FILE} is not the one of ${version}.`);
  }
  const listed = release.files;
  if (!listed || typeof listed !== "object" || Array.isArray(listed)) throw new BundleError(`${RELEASE_FILE} lists no files.`);
  const info = new Map<string, Pick<BundleFile, "sha" | "mode">>();
  for (const [path, value] of Object.entries(listed as Record<string, unknown>)) {
    if (!isManagedPath(path)) throw new BundleError(`Refused path in the bundle: ${JSON.stringify(path)}.`);
    const { sha, mode } = (value ?? {}) as { sha?: unknown; mode?: unknown };
    if (typeof sha !== "string" || !/^[0-9a-f]{40}$/.test(sha) || (mode !== "100644" && mode !== "100755")) {
      throw new BundleError(`Invalid sha or mode for ${path}.`);
    }
    info.set(path, { sha, mode });
  }
  if (info.size > MAX_FILES) throw new BundleError("Too many files in the bundle.");
  const files: BundleFile[] = [];
  const seen = new Set<string>();
  for (const entry of rest) {
    const meta = info.get(entry.path);
    if (!meta || seen.has(entry.path)) throw new BundleError(`Unexpected file in the bundle: ${JSON.stringify(entry.path)}.`);
    seen.add(entry.path);
    files.push({ path: entry.path, ...meta, bytes: entry.bytes });
  }
  if (files.length !== info.size) throw new BundleError("Files listed in the release json are missing from the bundle.");
  if (!Array.isArray(release.removed)) throw new BundleError(`${RELEASE_FILE} has no "removed" list.`);
  const removed = new Set<string>();
  for (const path of release.removed) {
    if (typeof path !== "string" || !isManagedPath(path) || info.has(path)) throw new BundleError(`Refused removed path: ${JSON.stringify(path)}.`);
    removed.add(path);
  }
  return { version, files, removed: [...removed] };
}

// ---- wrangler.jsonc ----------------------------------------------------------------------

/** wrangler.jsonc to plain JSON: comments and trailing commas go; strings are kept as they are. */
export function stripJsonc(text: string): string {
  let plain = "";
  for (let i = 0; i < text.length; ) {
    const c = text[i]!;
    if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      plain += text.slice(i, j + 1);
      i = j + 1;
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
    } else if (c === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end === -1 ? text.length : end + 2;
    } else {
      plain += c;
      i++;
    }
  }
  let out = "";
  for (let i = 0; i < plain.length; ) {
    const c = plain[i]!;
    if (c === '"') {
      let j = i + 1;
      while (j < plain.length && plain[j] !== '"') j += plain[j] === "\\" ? 2 : 1;
      out += plain.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (c === ",") {
      let j = i + 1;
      while (j < plain.length && /\s/.test(plain[j]!)) j++;
      if (plain[j] === "}" || plain[j] === "]") {
        i++;
        continue;
      }
    }
    out += c;
    i++;
  }
  return out;
}

type WranglerConfig = Record<string, unknown> & { name?: unknown; vars?: unknown; kv_namespaces?: unknown };

/** wrangler.jsonc as an object, or null when it isn't one. */
export function parseWrangler(text: string | null): WranglerConfig | null {
  if (text === null) return null;
  try {
    const config = JSON.parse(stripJsonc(text)) as unknown;
    return config && typeof config === "object" && !Array.isArray(config) ? (config as WranglerConfig) : null;
  } catch {
    return null;
  }
}

const objectOf = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** The copy's own values: the Worker name and OWNER_GITHUB_LOGIN, as the Deploy form wrote them. */
export function wranglerValues(text: string): { name?: string; owner?: string } {
  const config = parseWrangler(text);
  if (!config) return {};
  const owner = objectOf(config.vars).OWNER_GITHUB_LOGIN;
  return { name: typeof config.name === "string" ? config.name : undefined, owner: typeof owner === "string" ? owner : undefined };
}

/** Upstream's wrangler.jsonc keeps these on one line each, in this format: checkWranglerFormat (and a test) guards it. */
const NAME_LINE = /^([ \t]*)"name": "(?:[^"\\\r\n]|\\.)*"(,?)([ \t]*\r?)$/m;
const OWNER_LINE = /^([ \t]*)"OWNER_GITHUB_LOGIN": "(?:[^"\\\r\n]|\\.)*"(,?)([ \t]*\r?)$/m;
/** A KV binding without an id, alone on its line: `{ "binding": "OAUTH_KV" }`. */
const kvLine = (binding: string) => new RegExp(`\\{ "binding": ${JSON.stringify(binding).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\}`);
/** Top-level settings of the copy kept when upstream has none: where the owner serves the Worker. */
const KEPT_TOP_LEVEL = ["routes", "route"];

/** Adds lines after a matched line, keeping its indentation, its comma and its line ending. */
function addLinesAfter(text: string, line: RegExp, extra: Array<[string, unknown]>): string {
  if (extra.length === 0) return text;
  return text.replace(line, (all: string, indent: string, comma: string, tail: string) => {
    const head = all.slice(0, all.length - comma.length - tail.length);
    const lines = extra.map(([key, value]) => `${indent}${JSON.stringify(key)}: ${JSON.stringify(value)}`);
    return [head, ...lines].map((line, i) => `${line}${i < lines.length ? "," : comma}${tail}`).join("\n");
  });
}

/**
 * The new upstream wrangler.jsonc with the copy's own settings put back: its Worker
 * name and OWNER_GITHUB_LOGIN (upstream's when not found), the ids of its KV
 * namespaces (by binding), its routes, and the variables it added.
 */
export function mergeWrangler(upstream: string, copy: string | null): string {
  const mine = parseWrangler(copy);
  if (!mine) return upstream;
  const theirs = parseWrangler(upstream) ?? {};
  const values = wranglerValues(copy!);
  let text = upstream;
  const put = (line: RegExp, key: string, value: string | undefined) => {
    if (value === undefined) return;
    text = text.replace(line, (_all, indent: string, comma: string, tail: string) => `${indent}"${key}": ${JSON.stringify(value)}${comma}${tail}`);
  };
  put(NAME_LINE, "name", values.name);
  put(OWNER_LINE, "OWNER_GITHUB_LOGIN", values.owner);
  // The KV namespaces' ids, when the copy has them (Wrangler writes them back after creating one).
  for (const kv of Array.isArray(mine.kv_namespaces) ? mine.kv_namespaces : []) {
    const { binding, id } = objectOf(kv);
    if (typeof binding !== "string" || typeof id !== "string" || !/^[0-9a-f]{32}$/i.test(id)) continue;
    text = text.replace(kvLine(binding), `{ "binding": ${JSON.stringify(binding)}, "id": ${JSON.stringify(id)} }`);
  }
  // The variables the copy added: after OWNER_GITHUB_LOGIN.
  const upstreamVars = objectOf(theirs.vars);
  const addedVars = Object.entries(objectOf(mine.vars)).filter(([key]) => !(key in upstreamVars));
  text = addLinesAfter(text, OWNER_LINE, addedVars);
  // Routes or a custom domain: after the name.
  text = addLinesAfter(text, NAME_LINE, KEPT_TOP_LEVEL.filter((key) => key in mine && !(key in theirs)).map((key) => [key, mine[key]]));
  return text;
}

/**
 * Whether upstream's wrangler.jsonc keeps the format mergeWrangler relies on: a copy's
 * values all land, and nothing else changes. A problem to fix before releasing, or null.
 */
export function checkWranglerFormat(upstream: string): string | null {
  const config = parseWrangler(upstream);
  if (!config) return "wrangler.jsonc is not a JSON object.";
  const bindings = (Array.isArray(config.kv_namespaces) ? config.kv_namespaces : []).map((kv) => objectOf(kv).binding).filter((b): b is string => typeof b === "string");
  const id = "0123456789abcdef0123456789abcdef";
  const routes = [{ pattern: "memory.sentinel.example", custom_domain: true }];
  const sentinel = {
    name: "sentinel-name",
    routes,
    kv_namespaces: bindings.map((binding) => ({ binding, id })),
    vars: { OWNER_GITHUB_LOGIN: "sentinel-owner", SENTINEL_VAR: "sentinel" },
  };
  const merged = parseWrangler(mergeWrangler(upstream, JSON.stringify(sentinel)));
  if (!merged) return "Merging a copy's values into wrangler.jsonc gives invalid JSONC.";
  const problems: string[] = [];
  const vars = objectOf(merged.vars);
  if (merged.name !== sentinel.name) problems.push('the top-level "name" is not on its own line as `"name": "…",`');
  if (vars.OWNER_GITHUB_LOGIN !== "sentinel-owner") problems.push('vars.OWNER_GITHUB_LOGIN is not on its own line as `"OWNER_GITHUB_LOGIN": "…"`');
  if (vars.SENTINEL_VAR !== "sentinel") problems.push("a copy's own variables can't be added after OWNER_GITHUB_LOGIN");
  if (!("routes" in config) && JSON.stringify(merged.routes) !== JSON.stringify(routes)) problems.push("a copy's routes can't be added after the name");
  const kvs = Array.isArray(merged.kv_namespaces) ? merged.kv_namespaces.map(objectOf) : [];
  for (const binding of bindings) {
    if (kvs.find((kv) => kv.binding === binding)?.id !== id) problems.push(`the KV binding ${binding} is not on one line as \`{ "binding": "${binding}" }\``);
  }
  if (problems.length) return `wrangler.jsonc's format changed: ${problems.join("; ")}.`;
  // Nothing but those values changed.
  const back = structuredClone(merged);
  back.name = config.name;
  const backVars = objectOf(back.vars);
  backVars.OWNER_GITHUB_LOGIN = objectOf(config.vars).OWNER_GITHUB_LOGIN;
  delete backVars.SENTINEL_VAR;
  if (!("routes" in config)) delete back.routes;
  if (Array.isArray(back.kv_namespaces)) {
    back.kv_namespaces = back.kv_namespaces.map((kv) => {
      const { id: _id, ...rest } = objectOf(kv);
      return rest;
    });
  }
  return JSON.stringify(back) === JSON.stringify(config) ? null : "Merging a copy's values into wrangler.jsonc changes other settings too.";
}

/** The file as text when it is valid UTF-8 without NUL bytes (sent as a tree entry's content), else null (uploaded as a blob). */
function textOf(bytes: Uint8Array): string | null {
  try {
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    return text.includes("\0") ? null : text;
  } catch {
    return null;
  }
}

// ---- finding the owner's copy ----------------------------------------------------------------

function githubHeaders(token: string, accept = "application/vnd.github+json"): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: accept,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "one-ai-memory",
  };
}

/** The repository is a copy of this project: its root has a package.json named "one-ai-memory" and a wrangler.jsonc. */
export function isProjectCopy(packageJson: string | null, wrangler: string | null): boolean {
  if (packageJson === null || wrangler === null) return false;
  try {
    return (JSON.parse(packageJson) as { name?: unknown }).name === "one-ai-memory";
  } catch {
    return false;
  }
}

/**
 * Whether a repository the owner gave the app is a copy of this project (see
 * isProjectCopy). Returns the Worker name its wrangler.jsonc gives ("" when
 * none), or null for any other repository. Throws when GitHub doesn't answer:
 * the caller can't tell, and must not take the repository for something else.
 */
export async function detectCopy(repo: InstalledRepo, token: string, fetchImpl: GithubFetch): Promise<{ workerName: string } | null> {
  const raw = async (path: string): Promise<string | null> => {
    const response = await fetchImpl(`${API}/repos/${repo.fullName}/contents/${path}?ref=${encodeURIComponent(repo.defaultBranch)}`, {
      headers: githubHeaders(token, "application/vnd.github.raw+json"),
      signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`GitHub refused to read ${path} in ${repo.fullName} (${response.status}).`);
    return fromUtf8(await readAtMost(response.body, MAX_CONTENTS_BYTES));
  };
  const pkg = await raw("package.json");
  if (pkg === null) return null;
  try {
    if ((JSON.parse(pkg) as { name?: unknown }).name !== "one-ai-memory") return null;
  } catch {
    return null;
  }
  const wrangler = await raw("wrangler.jsonc");
  if (!isProjectCopy(pkg, wrangler)) return null;
  return { workerName: wranglerValues(wrangler!).name ?? "" };
}

/** Several copies: the one deployed at this address (its workers.dev hostname starts with the Worker name), else the first. */
export function pickCopy<T extends { workerName: string }>(copies: T[], hostname: string): T | undefined {
  const label = hostname.toLowerCase().endsWith(".workers.dev") ? hostname.split(".")[0]!.toLowerCase() : null;
  return copies.find((c) => label !== null && c.workerName.toLowerCase() === label) ?? copies[0];
}

// ---- the update --------------------------------------------------------------------------

export interface UpdateRequest {
  kv: AppKV;
  installation: Installation;
  fetch: GithubFetch;
  /** The owner: the commit's author. */
  author: CommitAuthor;
  /** The owner's GitHub login, for the commit's "via:" line. */
  login: string;
  /** The running version (tests). */
  current?: string;
}

export type UpdateResult =
  | { ok: true; upToDate: true }
  | { ok: true; target: string; commit: string; changed: number; removed: number };

interface TreeEntry {
  path: string;
  mode: string;
  type: "blob";
  content?: string;
  sha?: string | null;
}

const isTimeout = (error: unknown) => error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");

/** The release `target` as version.json announces it, and the releases between the running version and it. */
async function release(kv: AppKV, fetchImpl: GithubFetch, current: string, target: string): Promise<{ found: Release; steps: Release[] }> {
  let check = await checkForUpdates(kv, fetchImpl, { current });
  let found = check.manifest?.releases.find((r) => r.version === target);
  if (!found) {
    // Announced after this isolate's last look: ask once more (still at most once a minute).
    check = await checkForUpdates(kv, fetchImpl, { force: true, current });
    found = check.manifest?.releases.find((r) => r.version === target);
  }
  if (!found) {
    if (!check.manifest) throw new HttpError(503, "updateCheckFailed");
    throw new HttpError(404, "updateUnknown", { version: target });
  }
  const steps = check.manifest!.releases.filter((r) => compareVersions(r.version, current) > 0 && compareVersions(r.version, target) <= 0);
  return { found, steps };
}

async function download(found: Release, kv: AppKV, fetchImpl: GithubFetch): Promise<Bundle> {
  let bytes: Uint8Array;
  try {
    // GitHub answers with a redirect to its storage: fetch follows it.
    const response = await fetchImpl(found.bundle, {
      headers: { "User-Agent": "one-ai-memory", Accept: "application/octet-stream" },
      redirect: "follow",
      signal: AbortSignal.timeout(BUNDLE_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
    if (Number(response.headers.get("Content-Length") ?? 0) > MAX_BUNDLE_BYTES) throw new TooLargeError("the bundle is too large");
    bytes = await readAtMost(response.body, MAX_BUNDLE_BYTES);
  } catch (error) {
    console.warn(`Update: could not download ${found.bundle}`, error);
    throw new HttpError(502, "updateBundle", { version: found.version });
  }
  try {
    const sha256 = await sha256Hex(bytes);
    if (sha256 !== found.sha256) {
      // Maybe the bundle was published again under the same tag since this isolate read version.json: read it once more.
      const fresh = (await checkForUpdates(kv, fetchImpl, { force: true })).manifest?.releases.find((r) => r.version === found.version);
      if (fresh?.sha256 !== sha256 || fresh.bundle !== found.bundle) throw new BundleError("The bundle's sha256 is not the one version.json lists.");
    }
    return await unpackBundle(bytes, found.version);
  } catch (error) {
    if (!(error instanceof BundleError)) throw error;
    console.warn(`Update: the bundle of ${found.version} was refused: ${error.message}`);
    throw new HttpError(502, "updateBundle", { version: found.version });
  }
}

/**
 * Commits the release `target` to the owner's copy of the project. Errors are
 * HttpErrors with a message key; nothing is written unless the bundle passed
 * every check, and the branch only moves forward.
 */
export async function runUpdate(request: UpdateRequest, target: string): Promise<UpdateResult> {
  const { kv, installation: inst, fetch: fetchImpl } = request;
  const current = request.current ?? VERSION;
  const repo = inst.codeRepo;
  const branch = inst.codeBranch || "main";
  if (!inst.app || !inst.installationId || !repo) throw new HttpError(409, "updateNotLinked");
  // Never the memory: an update only ever writes the project's own code.
  if (inst.repo && repo.toLowerCase() === inst.repo.toLowerCase()) throw new HttpError(409, "updateNotLinked");
  if (!isVersion(target)) throw new HttpError(400, "badRequest");
  if (compareVersions(target, current) <= 0) return { ok: true, upToDate: true };
  const { found, steps } = await release(kv, fetchImpl, current, target);
  // A release with manual steps can't be updated to with one click, nor jumped over: its steps would be missed.
  // Named: the oldest such release, the first the owner has to go through.
  const manual = steps.findLast((r) => r.manual);
  if (manual) throw new HttpError(409, "updateManual", { version: manual.version });

  let token: string;
  try {
    token = await installationToken(kv, inst.app, inst.installationId, fetchImpl, repo);
  } catch (error) {
    if (error instanceof GithubAccessError) throw new HttpError(502, "updateRefused", { repo });
    if (isTimeout(error)) throw new HttpError(504, "updateTimeout");
    throw error;
  }
  const bundle = await download(found, kv, fetchImpl);

  /** One call to GitHub's API for the copy, answer included, within GITHUB_TIMEOUT_MS. */
  const call = async (method: string, path: string, body?: unknown): Promise<{ status: number; ok: boolean; text: string }> => {
    try {
      const response = await fetchImpl(`${API}/repos/${repo}${path}`, {
        method,
        headers: { ...githubHeaders(token), ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
      });
      return { status: response.status, ok: response.ok, text: await response.text() };
    } catch (error) {
      if (isTimeout(error)) {
        console.warn(`Update: GitHub took too long for ${method} ${path} in ${repo}`);
        throw new HttpError(504, "updateTimeout");
      }
      throw error;
    }
  };
  const refused = (response: { status: number; text: string }, action: string): never => {
    const detail = response.text.slice(0, 300);
    if ([401, 403, 404, 409, 422].includes(response.status)) {
      console.warn(`Update: GitHub refused to ${action} in ${repo} (${response.status}): ${detail}`);
      throw new HttpError(502, "updateRefused", { repo });
    }
    throw new Error(`GitHub error ${response.status} while trying to ${action} in ${repo}: ${detail}`);
  };
  const answer = <T>(response: { status: number; ok: boolean; text: string }, action: string): T => {
    if (!response.ok) return refused(response, action);
    try {
      return JSON.parse(response.text) as T;
    } catch {
      throw new Error(`Unexpected answer from GitHub while trying to ${action} in ${repo}.`);
    }
  };
  const isSha = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{40,64}$/.test(value);
  /** The branch is gone (renamed or deleted): remember the copy's current default branch for the next try. */
  const branchGone = async (): Promise<never> => {
    const info = await call("GET", "");
    let next: unknown;
    try {
      next = info.ok ? (JSON.parse(info.text) as { default_branch?: unknown }).default_branch : undefined;
    } catch {
      next = undefined;
    }
    if (typeof next === "string" && next && next !== branch) {
      try {
        await writeInstallation(kv, { ...inst, codeBranch: next });
      } catch (error) {
        console.warn("Update: could not remember the copy's new branch", error);
      }
    }
    throw new HttpError(409, "updateBranchGone", { branch, repo });
  };

  /** The copy's blobs read so far (only wrangler.jsonc), and the binary files uploaded, across attempts. */
  const blobs = new Map<string, string | null>();
  const uploaded = new Map<string, string>();
  const branchPath = branch.split("/").map(encodeURIComponent).join("/");

  for (let attempt = 1; ; attempt++) {
    const headResponse = await call("GET", `/branches/${branchPath}`);
    if (headResponse.status === 404) await branchGone();
    const head = answer<{ commit?: { sha?: unknown; commit?: { tree?: { sha?: unknown } } } }>(headResponse, `read the branch ${branch}`);
    const headSha = head.commit?.sha;
    const baseTree = head.commit?.commit?.tree?.sha;
    if (!isSha(headSha) || !isSha(baseTree)) throw new Error("Unexpected answer from GitHub for the branch.");
    const listing = answer<{ tree?: Array<{ path?: string; mode?: string; type?: string; sha?: string }>; truncated?: boolean }>(
      await call("GET", `/git/trees/${baseTree}?recursive=1`),
      "read the files",
    );
    if (listing.truncated) throw new HttpError(413, "updateTreeTooBig");
    const tree = new Map<string, { mode: string; sha: string }>();
    for (const entry of listing.tree ?? []) {
      if (entry.type === "blob" && entry.path && entry.mode && entry.sha) tree.set(entry.path, { mode: entry.mode, sha: entry.sha });
    }

    const entries: TreeEntry[] = [];
    const binary: BundleFile[] = [];
    for (const file of bundle.files) {
      let sha = file.sha;
      // Decoded only when needed: wrangler.jsonc, and the files that changed.
      let text: string | null | undefined;
      if (file.path === "wrangler.jsonc") text = textOf(file.bytes);
      if (typeof text === "string") {
        const mine = tree.get(file.path);
        if (mine && !blobs.has(mine.sha)) {
          const blob = answer<{ content?: string; encoding?: string }>(await call("GET", `/git/blobs/${mine.sha}`), "read wrangler.jsonc");
          blobs.set(mine.sha, blob.encoding === "base64" && blob.content !== undefined ? textOf(fromBase64(blob.content)) : null);
        }
        const copyText = mine ? (blobs.get(mine.sha) ?? null) : null;
        const merged = mergeWrangler(text, copyText);
        if (mine) {
          // The copy's Worker name (and owner) must survive, or Workers Builds would deploy another Worker, without its data.
          const before = copyText === null ? {} : wranglerValues(copyText);
          const after = wranglerValues(merged);
          if (before.name === undefined || after.name !== before.name || (before.owner !== undefined && after.owner !== before.owner)) {
            console.warn(`Update: the wrangler.jsonc of ${repo} could not be merged with ${target}'s.`);
            throw new HttpError(409, "updateWrangler");
          }
        }
        if (merged !== text) {
          text = merged;
          sha = await gitBlobSha(utf8(merged));
        }
      }
      const existing = tree.get(file.path);
      if (existing?.sha === sha && existing.mode === file.mode) continue;
      if (text === undefined) text = textOf(file.bytes);
      if (text !== null) entries.push({ path: file.path, mode: file.mode, type: "blob", content: text });
      else binary.push(file);
    }
    let removed = 0;
    for (const path of bundle.removed) {
      const existing = tree.get(path);
      if (!existing) continue;
      entries.push({ path, mode: existing.mode, type: "blob", sha: null });
      removed++;
    }
    // Counted across both tries: a file uploaded in the first one stays uploaded.
    const uploads = new Set([...uploaded.keys(), ...binary.map((file) => file.path)]).size;
    if (uploads > MAX_BINARY_CHANGES) throw new HttpError(413, "updateTooLarge", { count: String(uploads) });
    for (const file of binary) {
      let sha = uploaded.get(file.path);
      if (!sha) {
        const blob = answer<{ sha?: unknown }>(
          await call("POST", "/git/blobs", { content: toBase64(file.bytes), encoding: "base64" }),
          `upload ${file.path}`,
        );
        // GitHub hashes what it received: it must be the file the release json describes.
        if (blob.sha !== file.sha) {
          console.warn(`Update: ${file.path} in the bundle of ${target} is not the file its release json describes.`);
          throw new HttpError(502, "updateBundle", { version: target });
        }
        sha = file.sha;
        uploaded.set(file.path, sha);
      }
      entries.push({ path: file.path, mode: file.mode, type: "blob", sha });
    }
    if (entries.length === 0) return { ok: true, upToDate: true };

    const newTree = answer<{ sha?: unknown }>(await call("POST", "/git/trees", { base_tree: baseTree, tree: entries }), "write the files");
    if (!isSha(newTree.sha)) throw new Error("Unexpected answer from GitHub for the new tree.");
    const commit = answer<{ sha?: unknown }>(
      await call("POST", "/git/commits", {
        message: `Update One AI Memory to ${target}\n\nvia: ${request.login} · web`,
        tree: newTree.sha,
        parents: [headSha],
        author: request.author,
      }),
      "commit the update",
    );
    if (!isSha(commit.sha)) throw new Error("Unexpected answer from GitHub for the new commit.");
    const moved = await call("PATCH", `/git/refs/heads/${branchPath}`, { sha: commit.sha, force: false });
    if (!moved.ok) {
      // Someone pushed in between: the commit is not a fast-forward any more. Start again from the new head, once.
      if ((moved.status === 409 || moved.status === 422) && /fast.?forward/i.test(moved.text)) {
        if (attempt < 2) continue;
        throw new HttpError(409, "updateMoved");
      }
      if (moved.status === 404 || /reference does not exist/i.test(moved.text)) await branchGone();
      if ([403, 409, 422].includes(moved.status) && /protected|rule/i.test(moved.text)) {
        console.warn(`Update: ${branch} is protected in ${repo}: ${moved.text.slice(0, 300)}`);
        throw new HttpError(409, "updateProtected", { repo, branch });
      }
      refused(moved, `move ${branch}`);
    }
    try {
      await writePending(kv, { target, commit: commit.sha, since: new Date().toISOString() });
    } catch (error) {
      // The copy has the update and Cloudflare is publishing it: the page follows it from this answer.
      console.warn("Update: could not remember the update on its way", error);
    }
    return { ok: true, target, commit: commit.sha, changed: entries.length - removed, removed };
  }
}
