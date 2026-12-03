/**
 * The GitHub App that the setup wizard creates in one click (manifest flow).
 * It replaces both the OAuth App (owner sign-in) and the personal access
 * token (memory access): installation tokens last one hour and are minted
 * here, signed with the app's private key, so nothing ever has to be renewed.
 */

export interface AppCredentials {
  id: number;
  slug: string;
  name: string;
  htmlUrl: string;
  clientId: string;
  clientSecret: string;
  /** The private key as GitHub returns it (PKCS#1 PEM). */
  pem: string;
}

export interface AppOwner {
  id: string;
  login: string;
}

export type GithubFetch = (input: string, init?: RequestInit) => Promise<Response>;

const API = "https://api.github.com";
const USER_AGENT = "one-ai-memory";

function headers(extra: Record<string, string> = {}): Headers {
  return new Headers({
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": USER_AGENT,
    ...extra,
  });
}

/** A server on this machine (a local test), not a deployed one. */
export function isLocalOrigin(origin: string): boolean {
  const host = new URL(origin).hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host.endsWith(".localhost");
}

/**
 * App names are unique on GitHub and at most 34 characters. A local test gets
 * its own name, so it doesn't take the one the real server will want; if the
 * name is taken anyway, the owner changes it on GitHub's page.
 */
export function appName(ownerLogin: string, local = false): string {
  const base = local ? "one-ai-memory-local" : "one-ai-memory";
  const suffix = ownerLogin.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 34 - base.length - 1);
  return suffix ? `${base}-${suffix}` : base;
}

/** The manifest posted to github.com/settings/apps/new. */
export function appManifest(origin: string, ownerLogin: string, description: string): Record<string, unknown> {
  return {
    name: appName(ownerLogin, isLocalOrigin(origin)),
    url: origin,
    description,
    public: false,
    redirect_url: `${origin}/setup/github/callback`,
    callback_urls: [`${origin}/callback`],
    setup_url: `${origin}/setup/installed`,
    setup_on_update: true,
    request_oauth_on_install: false,
    hook_attributes: { url: `${origin}/setup/hook`, active: false },
    default_permissions: { contents: "write", metadata: "read" },
    default_events: [],
  };
}

/** Exchanges the manifest flow's code for the new app's credentials. */
export async function convertManifest(code: string, fetchImpl: GithubFetch): Promise<{ app: AppCredentials; owner: AppOwner & { type: string } }> {
  if (!/^[\w-]{1,100}$/.test(code)) throw new Error("Invalid manifest code.");
  const response = await fetchImpl(`${API}/app-manifests/${code}/conversions`, { method: "POST", headers: headers() });
  if (!response.ok) throw new Error(`GitHub refused the app creation (${response.status}).`);
  const body = (await response.json()) as {
    id: number;
    slug?: string;
    name: string;
    html_url: string;
    client_id: string;
    client_secret: string;
    pem: string;
    owner?: { id?: number; login?: string; type?: string } | null;
  };
  if (!body.pem || !body.client_id || !body.client_secret || !body.owner?.id || !body.owner.login) {
    throw new Error("Unexpected answer from GitHub for the app creation.");
  }
  return {
    app: {
      id: body.id,
      slug: body.slug ?? body.name.toLowerCase().replace(/[^a-z0-9-]+/g, "-"),
      name: body.name,
      htmlUrl: body.html_url,
      clientId: body.client_id,
      clientSecret: body.client_secret,
      pem: body.pem,
    },
    owner: { id: String(body.owner.id), login: body.owner.login, type: body.owner.type ?? "User" },
  };
}

// ---- RS256 app JWT -------------------------------------------------------------------

function base64ToBytes(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** DER length octets. */
function derLength(length: number): number[] {
  if (length < 0x80) return [length];
  const out: number[] = [];
  for (let n = length; n > 0; n >>= 8) out.unshift(n & 0xff);
  return [0x80 | out.length, ...out];
}

function der(tag: number, content: Uint8Array): Uint8Array {
  const length = derLength(content.length);
  const out = new Uint8Array(1 + length.length + content.length);
  out[0] = tag;
  out.set(length, 1);
  out.set(content, 1 + length.length);
  return out;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** GitHub hands out PKCS#1 ("BEGIN RSA PRIVATE KEY"); WebCrypto only imports PKCS#8. */
export function pemToPkcs8(pem: string): Uint8Array {
  const body = pem.replace(/-----(BEGIN|END) [A-Z ]+-----/g, "").replace(/\s+/g, "");
  const bytes = base64ToBytes(body);
  if (/BEGIN PRIVATE KEY/.test(pem)) return bytes; // already PKCS#8
  const version = new Uint8Array([0x02, 0x01, 0x00]);
  // AlgorithmIdentifier: rsaEncryption (1.2.840.113549.1.1.1) with NULL parameters.
  const algorithm = new Uint8Array([0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00]);
  return der(0x30, concat(version, algorithm, der(0x04, bytes)));
}

const keyCache = new Map<string, Promise<CryptoKey>>();

function importKey(pem: string): Promise<CryptoKey> {
  let key = keyCache.get(pem);
  if (!key) {
    key = crypto.subtle.importKey("pkcs8", pemToPkcs8(pem), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
    keyCache.set(pem, key);
  }
  return key;
}

/** A short-lived JWT that authenticates as the app itself. */
export async function appJwt(app: Pick<AppCredentials, "clientId" | "pem">, now = Date.now()): Promise<string> {
  const encoder = new TextEncoder();
  const header = base64Url(encoder.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const issued = Math.floor(now / 1000) - 60; // allows for clock drift, as GitHub recommends
  const payload = base64Url(encoder.encode(JSON.stringify({ iat: issued, exp: issued + 540, iss: app.clientId })));
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", await importKey(app.pem), encoder.encode(`${header}.${payload}`));
  return `${header}.${payload}.${base64Url(new Uint8Array(signature))}`;
}

// ---- installations ---------------------------------------------------------------------

/** GitHub refused the app's access: the app was deleted, suspended or uninstalled, or its key revoked. */
export class GithubAccessError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "GithubAccessError";
    this.status = status;
  }
}

async function appGet(app: Pick<AppCredentials, "clientId" | "pem">, path: string, fetchImpl: GithubFetch): Promise<Response> {
  return fetchImpl(`${API}${path}`, { headers: headers({ Authorization: `Bearer ${await appJwt(app)}` }) });
}

/**
 * Whether the app still exists with this key. "gone" only when GitHub says so
 * (the app was deleted, or its key revoked); anything else counts as alive.
 */
export async function appStatus(app: AppCredentials, fetchImpl: GithubFetch): Promise<"alive" | "gone"> {
  try {
    const response = await appGet(app, "/app", fetchImpl);
    return response.status === 401 || response.status === 404 ? "gone" : "alive";
  } catch {
    return "alive";
  }
}

export interface InstallationInfo {
  id: number;
  accountId: string;
  accountLogin: string;
  /** "selected" when the owner picked the repositories, "all" for every repository of the account. */
  repositorySelection: "selected" | "all";
}

type RawInstallation = { id: number; account?: { id?: number; login?: string } | null; repository_selection?: string };

function toInstallation(body: RawInstallation): InstallationInfo | null {
  if (!body.account?.id || !body.account.login) return null;
  return {
    id: body.id,
    accountId: String(body.account.id),
    accountLogin: body.account.login,
    repositorySelection: body.repository_selection === "all" ? "all" : "selected",
  };
}

/** Reads an installation with the app JWT: the id in a redirect can be forged, this cannot. */
export async function getInstallation(app: AppCredentials, installationId: number, fetchImpl: GithubFetch): Promise<InstallationInfo | null> {
  const response = await appGet(app, `/app/installations/${installationId}`, fetchImpl);
  if (response.status === 404) return null;
  if (response.status === 401) throw new GithubAccessError("GitHub no longer accepts this app.", 401);
  if (!response.ok) throw new Error(`GitHub refused to read the installation (${response.status}).`);
  return toInstallation((await response.json()) as RawInstallation);
}

/** The app's installation on an account, when GitHub's redirect after installing was missed. */
export async function findInstallation(app: AppCredentials, accountId: string, fetchImpl: GithubFetch): Promise<InstallationInfo | null> {
  for (let page = 1; page <= 10; page++) {
    const response = await appGet(app, `/app/installations?per_page=100&page=${page}`, fetchImpl);
    if (response.status === 401) throw new GithubAccessError("GitHub no longer accepts this app.", 401);
    if (!response.ok) throw new Error(`GitHub refused to list the installations (${response.status}).`);
    const list = (await response.json()) as RawInstallation[];
    const found = list.map(toInstallation).find((i) => i?.accountId === accountId);
    if (found) return found;
    if (list.length < 100) break;
  }
  return null;
}

export interface InstallationToken {
  token: string;
  expiresAt: string;
}

/** What a token scoped to one repository may do with its files. */
export type ContentsAccess = "write" | "read";

/**
 * An installation token. With `repo` (the name without the owner), it can read
 * and write that repository only (only read it with `access` "read"); without,
 * it can only list the repositories the owner gave the app (to choose the memory
 * during setup).
 */
export async function createInstallationToken(
  app: AppCredentials,
  installationId: number,
  fetchImpl: GithubFetch,
  repo?: string,
  access: ContentsAccess = "write",
): Promise<InstallationToken> {
  const jwt = await appJwt(app);
  const scope = repo
    ? { repositories: [repo], permissions: { contents: access, metadata: "read" } }
    : { permissions: { metadata: "read" } };
  const response = await fetchImpl(`${API}/app/installations/${installationId}/access_tokens`, {
    method: "POST",
    headers: headers({ Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" }),
    body: JSON.stringify(scope),
  });
  if (response.status === 401 || response.status === 403 || response.status === 404 || response.status === 422) {
    throw new GithubAccessError(`GitHub refused an access token for the memory (${response.status}).`, response.status);
  }
  if (!response.ok) throw new Error(`GitHub refused an access token for the memory (${response.status}).`);
  const body = (await response.json()) as { token?: string; expires_at?: string };
  if (!body.token || !body.expires_at) throw new Error("Unexpected answer from GitHub for the access token.");
  return { token: body.token, expiresAt: body.expires_at };
}

export interface InstalledRepo {
  fullName: string;
  private: boolean;
  defaultBranch: string;
}

/** The repositories the owner gave the app access to (every page). */
export async function installationRepos(token: string, fetchImpl: GithubFetch): Promise<InstalledRepo[]> {
  const repos: InstalledRepo[] = [];
  let next: string | null = `${API}/installation/repositories?per_page=100`;
  for (let page = 0; next && page < 20; page++) {
    const response: Response = await fetchImpl(next, { headers: headers({ Authorization: `Bearer ${token}` }) });
    if (!response.ok) throw new Error(`GitHub refused to list the repositories (${response.status}).`);
    const body = (await response.json()) as { repositories?: Array<{ full_name: string; private: boolean; default_branch?: string }> };
    repos.push(...(body.repositories ?? []).map((r) => ({ fullName: r.full_name, private: r.private, defaultBranch: r.default_branch || "main" })));
    next = /<([^>]+)>;\s*rel="next"/.exec(response.headers.get("Link") ?? "")?.[1] ?? null;
    if (next && !next.startsWith(`${API}/`)) next = null;
  }
  return repos;
}
