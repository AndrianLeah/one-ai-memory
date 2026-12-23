/**
 * Where the server's configuration comes from.
 *
 * Wizard mode (the default): the setup wizard stores everything in KV: the
 * GitHub App it created, the owner, the memory repository. Nothing has to be
 * typed into wrangler.jsonc or set with `wrangler secret put`.
 *
 * Manual mode: when GITHUB_TOKEN, MEMORY_REPO and ALLOWED_GITHUB_USER_ID are
 * set, they win, as in the first versions (an OAuth App plus a fine-grained
 * token). The README says to set them as secrets: a variable set in the
 * dashboard disappears at the next `wrangler deploy`.
 */

import type { ConfigEnv } from "./env.ts";
import { type GithubFetch, globalFetch } from "./github.ts";
import { type AppCredentials, type AppOwner, type ContentsAccess, createInstallationToken, type InstallationToken, type RepoRef } from "./githubapp.ts";
import { type CacheKV, readStored, writeStored } from "./kv.ts";

export type { Lang } from "./layouts.ts";
import type { Lang } from "./layouts.ts";

export interface Installation {
  /** The canonical address of this server, fixed when the GitHub App is created. */
  origin: string;
  /** Language of the starter notes. */
  lang: Lang;
  app?: AppCredentials;
  owner?: AppOwner;
  installationId?: number;
  /** The memory's repository ("owner/name"), GitHub's number for it (the same if the owner renames it) and its default branch. */
  repo?: string;
  repoId?: number;
  branch?: string;
  /** Repositories to choose from, when the owner gave the app more than one. */
  repoCandidates?: string[];
  seeded?: boolean;
  profileDone?: boolean;
  completedAt?: string;
  /** Last problem to show in the wizard (a message key). */
  error?: string | null;
  /** Public repositories the app was given, refused because the memory must be private. */
  publicRepos?: string[];
  /**
   * The owner's copy of the project ("owner/name", the repository the Deploy button made),
   * when the owner added it to the app's installation: one-click updates commit to it.
   */
  codeRepo?: string;
  /** The copy's default branch, the one Workers Builds deploys. */
  codeBranch?: string;
  /** The Worker name in the copy's wrangler.jsonc (to point the owner to it in Cloudflare's dashboard). */
  codeWorker?: string;
  createdAt: string;
  updatedAt?: number;
}

export interface Runtime {
  mode: "manual" | "wizard";
  /** This server's public address, without a trailing slash. */
  baseUrl: string;
  /** Numeric id of the only GitHub account allowed in; null until the wizard knows it. */
  allowedUserId: string | null;
  /** GitHub login of the owner: from the installation, or OWNER_GITHUB_LOGIN while setting up. */
  ownerLogin: string | null;
  repo: string | null;
  branch: string;
  /** Credentials for "sign in with GitHub" (the GitHub App's, or the manual OAuth App's). */
  oauth: { clientId: string; clientSecret: string } | null;
  installation: Installation | null;
  /** The memory can be used: by assistants and by the web interface. */
  ready: boolean;
  /** A token that can read and write the memory repository. */
  githubToken(): Promise<string>;
  /** How the server reaches GitHub, for the settings page. */
  access: { kind: "token" } | { kind: "app"; name: string; htmlUrl: string };
}

const INSTALL_KEY = "install:v1";

export const filled = (value: string | undefined): value is string =>
  typeof value === "string" && value.trim() !== "" && !/REPLACE_WITH/i.test(value);

function isManual(env: ConfigEnv): boolean {
  return filled(env.GITHUB_TOKEN) && filled(env.MEMORY_REPO) && filled(env.ALLOWED_GITHUB_USER_ID);
}

/**
 * The last installation this isolate wrote. KV is eventually consistent: a
 * read right after a write can still return the old value, and the wizard
 * reads its own writes on the very next request. The copy only bridges that
 * gap: after a minute, KV is the truth again (a reset by hand included).
 */
const written = new WeakMap<object, Installation>();
const OWN_WRITE_MS = 60_000;

export async function readInstallation(kv: CacheKV, now = Date.now()): Promise<Installation | null> {
  const value = (await readStored(kv, INSTALL_KEY)) as Installation | null;
  const stored = value && typeof value === "object" && typeof value.origin === "string" ? value : null;
  const mine = written.get(kv);
  if (mine && now - (mine.updatedAt ?? 0) < OWN_WRITE_MS && (mine.updatedAt ?? 0) > (stored?.updatedAt ?? 0)) return mine;
  return stored;
}

export async function writeInstallation(kv: CacheKV, installation: Installation): Promise<void> {
  const value: Installation = { ...installation, updatedAt: Math.max(Date.now(), (installation.updatedAt ?? 0) + 1) };
  written.set(kv, value);
  await writeStored(kv, INSTALL_KEY, value);
}

const tokens = new Map<string, InstallationToken>();
const MARGIN_MS = 5 * 60_000;

/**
 * An installation token, reused while it has more than five minutes left
 * (memory, then KV). With `repo` it reads and writes that repository only (only reads it with `access` "read"); without, it can only
 * list the app's repositories. A read token is cached apart: it is never handed
 * out where a write token is expected.
 */
export async function installationToken(
  kv: CacheKV,
  app: AppCredentials,
  installationId: number,
  fetchImpl: GithubFetch,
  repo?: RepoRef,
  access: ContentsAccess = "write",
): Promise<string> {
  const now = Date.now();
  const fresh = (t: InstallationToken | null | undefined): t is InstallationToken =>
    !!t && Date.parse(t.expiresAt) - now > MARGIN_MS;
  const scope = repo ? `${repo.id ?? repo.fullName.toLowerCase()}${access === "read" ? ":read" : ""}` : "list";
  const memoKey = `${app.id}:${installationId}:${scope}`;
  const memo = tokens.get(memoKey);
  if (fresh(memo)) return memo.token;
  const key = `github-app-token:v2:${memoKey}`;
  try {
    const cached = (await kv.get(key, "json")) as InstallationToken | null;
    if (fresh(cached)) {
      tokens.set(memoKey, cached);
      return cached.token;
    }
  } catch {
    // mint a new one below
  }
  const minted = await createInstallationToken(app, installationId, fetchImpl, repo, access);
  tokens.set(memoKey, minted);
  const ttl = Math.floor((Date.parse(minted.expiresAt) - now - MARGIN_MS) / 1000);
  if (ttl >= 60) {
    try {
      await kv.put(key, JSON.stringify(minted), { expirationTtl: ttl });
    } catch (error) {
      console.warn("Could not cache the GitHub access token", error);
    }
  }
  return minted.token;
}

/** Forgets cached tokens (tests, or after the app is replaced). */
export function forgetTokens(): void {
  tokens.clear();
}

/**
 * PUBLIC_URL as an origin ("https://memory.example.com"), however it was typed: without https://, with
 * a path or a final slash. null when it is unset, or no address at all: the server then answers at the
 * address it is reached at, instead of failing on every request.
 */
export function publicUrl({ PUBLIC_URL }: Pick<ConfigEnv, "PUBLIC_URL">): string | null {
  if (!filled(PUBLIC_URL)) return null;
  const value = PUBLIC_URL.trim();
  try {
    const { protocol, origin } = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `https://${value}`);
    if (protocol === "https:" || protocol === "http:") return origin;
  } catch {
    // said below
  }
  console.error(`PUBLIC_URL is not a web address, so it is ignored: ${value}`);
  return null;
}

export async function loadRuntime(env: ConfigEnv, requestUrl: string, options: { fetch?: GithubFetch } = {}): Promise<Runtime> {
  const requestOrigin = new URL(requestUrl).origin;
  const fetchImpl = options.fetch ?? globalFetch;
  const pinned = publicUrl(env);

  if (isManual(env)) {
    const token = env.GITHUB_TOKEN!.trim();
    return {
      mode: "manual",
      baseUrl: pinned ?? requestOrigin,
      allowedUserId: env.ALLOWED_GITHUB_USER_ID!.trim(),
      ownerLogin: filled(env.OWNER_GITHUB_LOGIN) ? env.OWNER_GITHUB_LOGIN.trim() : null,
      repo: env.MEMORY_REPO!.trim(),
      branch: filled(env.MEMORY_BRANCH) ? env.MEMORY_BRANCH.trim() : "main",
      oauth:
        filled(env.GITHUB_CLIENT_ID) && filled(env.GITHUB_CLIENT_SECRET)
          ? { clientId: env.GITHUB_CLIENT_ID.trim(), clientSecret: env.GITHUB_CLIENT_SECRET.trim() }
          : null,
      installation: null,
      ready: true,
      githubToken: async () => token,
      access: { kind: "token" },
    };
  }

  const installation = await readInstallation(env.OAUTH_KV);
  const app = installation?.app;
  const installationId = installation?.installationId;
  const ready = !!(app && installationId && installation?.repo && installation.seeded && installation.owner);
  return {
    mode: "wizard",
    baseUrl: pinned ?? installation?.origin ?? requestOrigin,
    allowedUserId: installation?.owner?.id ?? null,
    ownerLogin: installation?.owner?.login ?? (filled(env.OWNER_GITHUB_LOGIN) ? env.OWNER_GITHUB_LOGIN.trim().replace(/^@/, "") : null),
    repo: installation?.repo ?? null,
    branch: installation?.branch ?? "main",
    oauth: app ? { clientId: app.clientId, clientSecret: app.clientSecret } : null,
    installation,
    ready,
    githubToken: async () => {
      if (!app || !installationId || !installation?.repo) throw new Error("The memory is not set up yet.");
      return installationToken(env.OAUTH_KV, app, installationId, fetchImpl, { fullName: installation.repo, id: installation.repoId });
    },
    access: app ? { kind: "app", name: app.name, htmlUrl: app.htmlUrl } : { kind: "token" },
  };
}
