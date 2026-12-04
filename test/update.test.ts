/**
 * Versions and one-click updates, end to end against an in-memory GitHub: the
 * version check (GitHub Pages' version.json), the owner's copy of the project
 * recognised by the setup wizard, and the update engine committing a release
 * bundle to that copy through the git data API.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { fromUtf8, gitBlobSha, gunzipAtMost, readAtMost, TooLargeError, utf8 } from "../src/bytes.ts";
import { forgetTokens, type Installation, readInstallation, writeInstallation } from "../src/config.ts";
import { SERVER_VERSION } from "../src/mcp.ts";
import { forgetAppChecks, handleSetup } from "../src/setup.ts";
import {
  checkWranglerFormat,
  isManagedPath,
  isSafePath,
  mergeWrangler,
  parseWrangler,
  pickCopy,
  RELEASE_FILE,
  sha256Hex,
  stripJsonc,
  wranglerValues,
} from "../src/update.ts";
import {
  checkForUpdates,
  compareVersions,
  forgetUpdateCheck,
  isVersion,
  parseManifest,
  parseVersion,
  readPending,
  VERSION,
  VERSION_URL,
  versionState,
} from "../src/version.ts";
import { createSession, handleWeb, type WebEnv } from "../src/web.ts";
import { buildTar, type FakeApp, FakeCodeRepo, FakeGitHub, FakeKV, gzip } from "./helpers.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const BASE = "https://one-ai-memory.me.workers.dev";
const COPY = "me/one-ai-memory";
const { privateKey: PEM, publicKey: PUBLIC_PEM } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs1", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
const publicKey = await crypto.subtle.importKey(
  "spki",
  Uint8Array.from(atob(PUBLIC_PEM.replace(/-----[A-Z ]+-----|\s+/g, "")), (c) => c.charCodeAt(0)),
  { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
  false,
  ["verify"],
);

/** Versions relative to this one, so the tests keep working after a release. */
const bump = (by: number) => {
  const [major, minor] = parseVersion(VERSION)!;
  return `${major}.${minor + by}.0`;
};
const NEXT = bump(1);
const LATER = bump(2);

const UPSTREAM_WRANGLER = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
/** The next release's wrangler.jsonc: a newer compatibility date. */
const NEW_WRANGLER = UPSTREAM_WRANGLER.replace(/"compatibility_date": "[^"]+"/, '"compatibility_date": "2027-01-15"');
/** What the Deploy form wrote into the owner's copy: another Worker name and the owner's login, reformatted. */
const COPY_WRANGLER = `{
  // edited by the Deploy button
  "name":"my-memory", "main": "src/index.ts",
  "compatibility_date": "2026-11-01",
  "vars": { "OWNER_GITHUB_LOGIN":"Me", },
}
`;

/** The owner's copy at the running version: some project files, plus things an update must leave alone. */
const OLD_FILES: Record<string, string> = {
  "package.json": `${JSON.stringify({ name: "one-ai-memory", version: VERSION }, null, 2)}\n`,
  "wrangler.jsonc": COPY_WRANGLER,
  "README.md": "# One AI Memory\n",
  "src/index.ts": "export default 1;\n",
  "src/old.ts": "// gone in the next release\n",
  "docs/index.html": "<p>landing page</p>\n",
  ".github/workflows/ci.yml": "on: push\n",
  "notes/mine.md": "# A file the owner added\n",
};
const LOGO = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff, 0xfe, 0x01]);
/** The next release's managed files. */
const NEW_FILES: Record<string, string | Uint8Array> = {
  "package.json": `${JSON.stringify({ name: "one-ai-memory", version: NEXT }, null, 2)}\n`,
  "wrangler.jsonc": NEW_WRANGLER,
  "README.md": "# One AI Memory\n",
  "src/index.ts": "export default 2;\n",
  "src/new.ts": "export const added = true;\r\n// keeps its CRLF and its accents: è\r\n",
  "web/public/logo.png": LOGO,
  "scripts/update.mjs": "#!/usr/bin/env node\nconsole.log('update');\n",
};

let github: FakeGitHub;
let kv: FakeKV;
let env: WebEnv;
let app: FakeApp;
let copy: FakeCodeRepo;
let cookie: string;

function newEnv(extra: Partial<WebEnv> = {}): WebEnv {
  return {
    OAUTH_KV: kv,
    OWNER_GITHUB_LOGIN: "me",
    OAUTH_PROVIDER: { listUserGrants: async () => ({ items: [] }), revokeGrant: async () => undefined },
    ...extra,
  };
}

const appCredentials = () => ({
  id: 1001,
  slug: "one-ai-memory-me",
  name: "one-ai-memory-me",
  htmlUrl: "https://github.com/apps/one-ai-memory-me",
  clientId: app.clientId,
  clientSecret: "app-secret",
  pem: PEM,
});

/** A finished wizard installation; with `linked`, the owner's copy is already known. */
async function installed(linked = true, extra: Partial<Installation> = {}): Promise<void> {
  await writeInstallation(kv, {
    origin: BASE,
    lang: "en",
    createdAt: "2026-12-01T00:00:00Z",
    app: appCredentials(),
    owner: { id: "42", login: "me" },
    installationId: 7,
    repo: github.repo,
    branch: "main",
    seeded: true,
    profileDone: true,
    completedAt: "2026-12-01T00:00:00Z",
    ...(linked ? { codeRepo: COPY, codeBranch: "main" } : {}),
    ...extra,
  });
}

beforeEach(async () => {
  forgetTokens();
  forgetAppChecks();
  forgetUpdateCheck();
  github = new FakeGitHub({ "context.md": "# About me\n\nMe.\n", "proposals.md": "# Rule proposals\n" });
  kv = new FakeKV();
  app = {
    pem: PEM,
    publicKey,
    clientId: "Iv23liTestClient",
    owner: { id: 42, login: "me", type: "User" },
    installations: new Map([
      [
        7,
        {
          accountId: 42,
          accountLogin: "me",
          repos: [
            { full_name: github.repo, private: true, default_branch: "main" },
            { full_name: COPY, private: true, default_branch: "main" },
          ],
        },
      ],
    ]),
    tokensIssued: 0,
  };
  github.app = app;
  copy = github.addCopy(await FakeCodeRepo.create(COPY, OLD_FILES));
  env = newEnv();
  cookie = (await createSession(env, { id: "42", login: "me" })).split(";")[0]!;
});

async function web(method: string, path: string, options: { body?: unknown; headers?: Record<string, string>; cookie?: string | null; fetch?: FakeGitHub["fetch"] } = {}) {
  const headers: Record<string, string> = { "Sec-Fetch-Site": "same-origin", "X-OAM-Lang": "en", ...options.headers };
  const session = options.cookie === undefined ? cookie : options.cookie;
  if (session) headers.Cookie = session;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  const response = await handleWeb(
    new Request(`${BASE}${path}`, { method, headers, body: options.body === undefined ? undefined : JSON.stringify(options.body) }),
    env,
    { fetch: options.fetch ?? github.fetch },
  );
  const data = response.headers.get("Content-Type")?.includes("json") ? ((await response.json()) as Record<string, any>) : {};
  return { status: response.status, data };
}

async function recheck(host = BASE, fetchImpl: FakeGitHub["fetch"] = github.fetch) {
  const response = await handleSetup(
    new Request(`${host}/api/setup/recheck`, {
      method: "POST",
      headers: { Cookie: cookie, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" },
      body: JSON.stringify({ installationId: 7 }),
    }),
    env,
    { fetch: fetchImpl },
  );
  return { status: response.status, data: (await response.json()) as Record<string, any> };
}

// ---- releases ----------------------------------------------------------------------------

const bundleUrl = (version: string) => `https://github.com/AndrianLeah/one-ai-memory/releases/download/v${version}/one-ai-memory-${version}.tar.gz`;

interface BuiltBundle {
  bytes: Uint8Array;
  sha256: string;
}

/** A release bundle, like scripts/bundle.mjs makes it: the release json first, then the files, no top-level folder. */
async function makeBundle(
  version: string,
  files: Record<string, string | Uint8Array>,
  options: {
    removed?: string[];
    modes?: Record<string, string>;
    /** Tar entries added without being listed. */
    extra?: Record<string, string>;
    /** Changes the release json before it is packed. */
    edit?: (release: { schema: number; version: string; files: Record<string, { sha: string; mode: string }>; removed: string[] }) => void;
  } = {},
): Promise<BuiltBundle> {
  const entries = Object.entries(files).map(([path, content]) => ({ path, bytes: typeof content === "string" ? utf8(content) : content }));
  const listed: Record<string, { sha: string; mode: string }> = {};
  for (const entry of entries) listed[entry.path] = { sha: await gitBlobSha(entry.bytes), mode: options.modes?.[entry.path] ?? "100644" };
  const release = { schema: 1, version, files: listed, removed: options.removed ?? [] };
  options.edit?.(release);
  const extra = Object.entries(options.extra ?? {}).map(([path, content]) => ({ path, bytes: utf8(content) }));
  const bytes = await gzip(buildTar([{ path: RELEASE_FILE, bytes: utf8(JSON.stringify(release)) }, ...entries, ...extra]));
  return { bytes, sha256: await sha256Hex(bytes) };
}

function releaseEntry(version: string, sha256: string, extra: Record<string, unknown> = {}) {
  return {
    version,
    date: "2026-12-04",
    url: `https://github.com/AndrianLeah/one-ai-memory/releases/tag/v${version}`,
    bundle: bundleUrl(version),
    sha256,
    security: false,
    manual: null,
    notes: { en: [`What's new in ${version}`], it: [`Novità della ${version}`] },
    ...extra,
  };
}

/** Puts version.json (newest first) and the bundles on the fake web. */
function publish(...releases: Array<{ entry: ReturnType<typeof releaseEntry>; bundle?: BuiltBundle }>): void {
  github.web.set(VERSION_URL, {
    body: JSON.stringify({ schema: 1, latest: releases[0]?.entry.version ?? null, releases: releases.map((r) => r.entry) }),
  });
  for (const { entry, bundle } of releases) if (bundle) github.web.set(entry.bundle, { body: bundle.bytes });
}

async function publishNext(options: Parameters<typeof makeBundle>[2] = {}, extra: Record<string, unknown> = {}): Promise<BuiltBundle> {
  const bundle = await makeBundle(NEXT, NEW_FILES, { removed: ["src/old.ts", "src/never-there.ts"], modes: { "scripts/update.mjs": "100755" }, ...options });
  publish({ entry: releaseEntry(NEXT, bundle.sha256, extra), bundle });
  return bundle;
}

/** Forgets the version check, in this isolate and in KV, so the next one reads version.json again. */
function freshCheck(): void {
  forgetUpdateCheck();
  kv.data.delete("update-check:v1");
}

const versionFetches = () => github.webCalls.filter((c) => c === `GET ${VERSION_URL}`).length;
const copyWrites = () => copy.calls.filter((c) => !c.startsWith("GET ")).length;

// ---- tests ---------------------------------------------------------------------------------

describe("versions", () => {
  it("compares x.y.z and ignores anything after it", () => {
    assert.ok(compareVersions("0.10.0", "0.9.9") > 0);
    assert.ok(compareVersions("1.0.0", "1.0.1") < 0);
    assert.ok(compareVersions("2.0.0", "1.99.99") > 0);
    assert.equal(compareVersions("1.2.3", "1.2.3"), 0);
    assert.equal(compareVersions("1.2.3-beta.1", "1.2.3"), 0);
    assert.deepEqual(parseVersion("12.0.7"), [12, 0, 7]);
    for (const bad of ["1.2", "v1.2.3", "1.2.3.4", "", "a.b.c", " 1.2.3"]) assert.equal(isVersion(bad), false, bad);
  });

  it("takes the server's version from package.json, the MCP server's included", () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
    assert.equal(VERSION, pkg.version);
    assert.equal(SERVER_VERSION, pkg.version);
  });

  it("accepts only a well-formed version.json about this project's releases", async () => {
    const good = { schema: 1, latest: NEXT, releases: [releaseEntry(NEXT, "a".repeat(64))] };
    assert.equal(parseManifest(good).latest, NEXT);
    assert.deepEqual(parseManifest({ schema: 1, latest: null, releases: [] }), { schema: 1, latest: null, releases: [] });
    const variants: Array<[string, (m: any) => void]> = [
      ["schema", (m) => (m.schema = 2)],
      ["latest not the newest", (m) => (m.latest = LATER)],
      ["version", (m) => (m.releases[0].version = "next")],
      ["date", (m) => (m.releases[0].date = "4 Dec 2026")],
      ["sha256", (m) => (m.releases[0].sha256 = "A".repeat(64))],
      ["bundle elsewhere", (m) => (m.releases[0].bundle = "https://evil.example/one-ai-memory.tar.gz")],
      ["bundle in a fork", (m) => (m.releases[0].bundle = "https://github.com/someone/one-ai-memory/releases/download/v1/x.tar.gz")],
      ["bundle out of the releases", (m) => (m.releases[0].bundle = "https://github.com/AndrianLeah/one-ai-memory/releases/download/../../../evil/x.tar.gz")],
      ["bundle out of the releases, encoded", (m) => (m.releases[0].bundle = "https://github.com/AndrianLeah/one-ai-memory/releases/download/%2e%2e/%2e%2e/x.tar.gz")],
      ["release page elsewhere", (m) => (m.releases[0].url = "https://example.com/AndrianLeah/one-ai-memory/releases/tag/v1")],
      ["security", (m) => (m.releases[0].security = "no")],
      ["manual", (m) => (m.releases[0].manual = "do it by hand")],
      ["notes", (m) => (m.releases[0].notes.en = [1, 2])],
      ["notes missing", (m) => delete m.releases[0].notes.it],
      ["listed twice", (m) => m.releases.push(releaseEntry(NEXT, "b".repeat(64)))],
      ["too many", (m) => (m.releases = Array.from({ length: 21 }, (_, i) => releaseEntry(`9.${i}.0`, "a".repeat(64))))],
    ];
    for (const [name, change] of variants) {
      const copyOf = structuredClone(good);
      change(copyOf);
      assert.throws(() => parseManifest(copyOf), { name: "ManifestError" }, name);
    }
    // Older entries first are put in order.
    const unordered = { schema: 1, latest: LATER, releases: [releaseEntry(NEXT, "a".repeat(64)), releaseEntry(LATER, "b".repeat(64))] };
    assert.deepEqual(parseManifest(unordered).releases.map((r) => r.version), [LATER, NEXT]);
  });

  it("reads version.json once, then from this isolate and from KV for 12 hours", async () => {
    await installed();
    publish({ entry: releaseEntry(NEXT, "a".repeat(64)) });
    const first = await web("GET", "/api/version");
    assert.equal(first.status, 200, JSON.stringify(first.data));
    assert.deepEqual(
      { current: first.data.current, latest: first.data.latest, behind: first.data.behind, security: first.data.security, failed: first.data.checkFailed },
      { current: VERSION, latest: NEXT, behind: true, security: false, failed: false },
    );
    assert.deepEqual(first.data.releases, [
      { version: NEXT, date: "2026-12-04", url: releaseEntry(NEXT, "").url, notes: [`What's new in ${NEXT}`], security: false, manual: null },
    ]);
    assert.ok(Date.parse(first.data.checkedAt) > 0);
    assert.equal(versionFetches(), 1);
    assert.equal(kv.ttls.get("update-check:v1"), 12 * 3600);

    await web("GET", "/api/version");
    forgetUpdateCheck(); // a new isolate: KV has it
    const again = await web("GET", "/api/version");
    assert.equal(again.data.latest, NEXT);
    assert.equal(versionFetches(), 1);
  });

  it("asks again on Check now, at most once a minute per isolate", async () => {
    await installed();
    publish({ entry: releaseEntry(NEXT, "a".repeat(64)) });
    await web("GET", "/api/version");
    publish({ entry: releaseEntry(LATER, "b".repeat(64)) }, { entry: releaseEntry(NEXT, "a".repeat(64)) });
    const soon = await web("POST", "/api/version/check");
    assert.deepEqual([soon.status, soon.data.latest, versionFetches()], [200, NEXT, 1]);
    const check = await checkForUpdates(kv, github.fetch, { force: true, now: Date.now() + 61_000 });
    assert.deepEqual([check.manifest?.latest, versionFetches()], [LATER, 2]);
    const state = await web("GET", "/api/version");
    assert.deepEqual(state.data.releases.map((r: { version: string }) => r.version), [LATER, NEXT]);
  });

  it("reads the list again once a new version runs, and never shows a latest older than it", async () => {
    await installed();
    publish({ entry: releaseEntry(VERSION, "c".repeat(64)) });
    assert.equal((await web("GET", "/api/version")).data.latest, VERSION);
    assert.equal(versionFetches(), 1);
    const rt = { mode: "wizard" as const, installation: await readInstallation(kv) };

    // Updated to NEXT before GitHub Pages lists it: the list is read again, and NEXT is the latest known.
    const early = await versionState(kv, rt, "en", github.fetch, { current: NEXT });
    assert.deepEqual([early.current, early.latest, early.behind, versionFetches()], [NEXT, NEXT, false, 2]);
    forgetUpdateCheck(); // a new isolate: the list in KV was read by NEXT, so it holds
    await versionState(kv, rt, "en", github.fetch, { current: NEXT });
    assert.equal(versionFetches(), 2);

    // A list cached before checks named their version is read again.
    const stored = JSON.parse(kv.data.get("update-check:v1")!);
    delete stored.version;
    kv.data.set("update-check:v1", JSON.stringify(stored));
    forgetUpdateCheck();
    publish({ entry: releaseEntry(NEXT, "a".repeat(64)) }, { entry: releaseEntry(VERSION, "c".repeat(64)) });
    const listed = await versionState(kv, rt, "en", github.fetch, { current: NEXT });
    assert.deepEqual([listed.latest, listed.behind, versionFetches()], [NEXT, false, 3]);
  });

  it("says when the check failed, for an hour, and keeps what it knew", async () => {
    await installed();
    github.web.set(VERSION_URL, { status: 503, body: "unavailable" });
    const failed = await web("GET", "/api/version");
    assert.deepEqual([failed.status, failed.data.checkFailed, failed.data.latest, failed.data.behind], [200, true, null, false]);
    assert.deepEqual(JSON.parse(kv.data.get("update-check:v1")!).failed, true);
    assert.equal(kv.ttls.get("update-check:v1"), 3600);

    forgetUpdateCheck();
    publish({ entry: releaseEntry(NEXT, "a".repeat(64)) });
    assert.equal((await web("POST", "/api/version/check")).data.latest, NEXT);
    // An invalid answer counts as a failure, but the last good list stays.
    github.web.set(VERSION_URL, { body: JSON.stringify({ schema: 1, latest: NEXT, releases: [{ ...releaseEntry(NEXT, "a".repeat(64)), bundle: "https://evil.example/x.tar.gz" }] }) });
    const check = await checkForUpdates(kv, github.fetch, { force: true, now: Date.now() + 61_000 });
    assert.deepEqual([check.failed, check.manifest?.latest], [true, NEXT]);
    const state = await web("GET", "/api/version");
    assert.deepEqual([state.data.checkFailed, state.data.latest, state.data.behind], [true, NEXT, true]);
  });

  it("shows only newer releases, in the request's language, and flags security fixes", async () => {
    await installed();
    publish(
      { entry: releaseEntry(LATER, "b".repeat(64), { security: true, notes: { en: ["Fixes a security issue"], it: [] } }) },
      { entry: releaseEntry(NEXT, "a".repeat(64), { manual: { en: "Run this by hand.", it: "Fallo a mano." } }) },
      { entry: releaseEntry(VERSION, "c".repeat(64)) },
    );
    const italian = await web("GET", "/api/version", { headers: { "X-OAM-Lang": "it" } });
    assert.deepEqual(italian.data.releases.map((r: { version: string }) => r.version), [LATER, NEXT]);
    assert.deepEqual(italian.data.releases[0].notes, ["Fixes a security issue"]); // no Italian notes: English
    assert.equal(italian.data.releases[1].manual, "Fallo a mano.");
    assert.equal(italian.data.security, true);
    const english = await web("GET", "/api/version");
    assert.deepEqual([english.data.releases[1].notes, english.data.releases[1].manual], [[`What's new in ${NEXT}`], "Run this by hand."]);

    freshCheck();
    publish({ entry: releaseEntry(VERSION, "c".repeat(64)) });
    const upToDate = await web("GET", "/api/version");
    assert.deepEqual([upToDate.data.latest, upToDate.data.behind, upToDate.data.releases, upToDate.data.security], [VERSION, false, [], false]);
  });

  it("reports an update on its way until this version runs, then forgets it", async () => {
    await installed();
    publish({ entry: releaseEntry(NEXT, "a".repeat(64)) });
    const pending = { target: NEXT, commit: "c".repeat(40), since: "2026-12-04T10:00:00.000Z" };
    await kv.put("update-pending:v1", JSON.stringify(pending));
    assert.deepEqual((await web("GET", "/api/version")).data.pending, pending);
    // The new version is deployed: the pending update is done.
    assert.equal(await readPending(kv, NEXT), null);
    assert.equal(kv.data.has("update-pending:v1"), false);

    await kv.put("update-pending:v1", JSON.stringify({ ...pending, target: VERSION }));
    assert.equal((await web("GET", "/api/version")).data.pending, null);
    assert.equal(kv.data.has("update-pending:v1"), false);
  });

  it("tells how this server is updated, and the Worker's name", async () => {
    publish({ entry: releaseEntry(NEXT, "a".repeat(64)) });
    await installed(true);
    assert.deepEqual((await web("GET", "/api/version")).data.updates, { mode: "app", repo: COPY, enableUrl: null, worker: "one-ai-memory" });
    await installed(false);
    assert.deepEqual((await web("GET", "/api/version")).data.updates, {
      mode: "enable",
      repo: null,
      enableUrl: "https://github.com/settings/installations/7",
      worker: "one-ai-memory",
    });
    // Installed from a terminal (npm run setup passes INSTALL_SOURCE): there is no copy to add.
    env = newEnv({ INSTALL_SOURCE: "terminal" });
    assert.deepEqual((await web("GET", "/api/version")).data.updates, { mode: "terminal", repo: null, enableUrl: null, worker: "one-ai-memory" });
    await installed(true);
    assert.equal((await web("GET", "/api/version")).data.updates.mode, "app");
    // Behind a custom domain, the name comes from the linked copy's wrangler.jsonc.
    env = newEnv();
    await installed(true, { codeWorker: "my-memory" });
    const custom = await handleWeb(new Request("https://memory.example.com/api/version", { headers: { Cookie: cookie, "X-OAM-Lang": "en" } }), env, {
      fetch: github.fetch,
    });
    assert.equal(((await custom.json()) as { updates: { worker: string } }).updates.worker, "my-memory");
    env = newEnv({ GITHUB_TOKEN: github.token, MEMORY_REPO: github.repo, ALLOWED_GITHUB_USER_ID: "42", PUBLIC_URL: BASE });
    assert.deepEqual((await web("GET", "/api/version")).data.updates, { mode: "terminal", repo: null, enableUrl: null, worker: "one-ai-memory" });
    const refused = await web("POST", "/api/update", { body: { version: NEXT } });
    assert.deepEqual([refused.status, refused.data.code], [409, "updateNotLinked"]);
  });

  it("answers the owner only, and takes writes from this app only", async () => {
    await installed();
    publish({ entry: releaseEntry(NEXT, "a".repeat(64)) });
    for (const [method, path] of [["GET", "/api/version"], ["POST", "/api/version/check"], ["POST", "/api/update"]] as const) {
      assert.equal((await web(method, path, { cookie: null, body: method === "POST" ? { version: NEXT } : undefined })).status, 401, path);
      const stranger = (await createSession(env, { id: "99", login: "stranger" })).split(";")[0]!;
      assert.equal((await web(method, path, { cookie: stranger, body: method === "POST" ? { version: NEXT } : undefined })).status, 401, path);
    }
    for (const path of ["/api/version/check", "/api/update"]) {
      const cross = await web("POST", path, { body: { version: NEXT }, headers: { "Sec-Fetch-Site": "cross-site" } });
      assert.equal(cross.status, 403, path);
    }
    assert.equal(versionFetches(), 0);
    assert.equal(copy.calls.length, 0);
  });
});

describe("the owner's copy of the project", () => {
  async function atRepoStep(repos: Array<{ full_name: string; private: boolean; default_branch: string }>): Promise<void> {
    app.installations.get(7)!.repos = repos;
    await writeInstallation(kv, { origin: BASE, lang: "en", createdAt: "2026-12-01T00:00:00Z", app: appCredentials(), owner: { id: "42", login: "me" } });
  }

  it("is recognised in the wizard and never offered as the memory", async () => {
    await atRepoStep([
      { full_name: COPY, private: true, default_branch: "main" },
      { full_name: github.repo, private: true, default_branch: "main" },
    ]);
    const status = await recheck();
    assert.equal(status.status, 200, JSON.stringify(status.data));
    assert.deepEqual([status.data.step, status.data.repo, status.data.repoCandidates, status.data.codeRepo, status.data.error], [
      "connect",
      github.repo,
      [],
      COPY,
      null,
    ]);
    const inst = await readInstallation(kv);
    assert.deepEqual([inst?.codeRepo, inst?.codeBranch], [COPY, "main"]);
    // Nothing was written to the copy: it was only read.
    assert.deepEqual(copy.calls, ["GET /contents/package.json", "GET /contents/wrangler.jsonc"]);
  });

  it("may be public: it is not a warning about a public memory", async () => {
    await atRepoStep([
      { full_name: github.repo, private: true, default_branch: "main" },
      { full_name: COPY, private: false, default_branch: "main" },
    ]);
    const status = await recheck();
    assert.deepEqual([status.data.error, status.data.publicRepos, status.data.codeRepo], [null, [], COPY]);
    // A copy alone is not a memory.
    await atRepoStep([{ full_name: COPY, private: false, default_branch: "main" }]);
    const alone = await recheck();
    assert.deepEqual([alone.data.error, alone.data.publicRepos, alone.data.repoCandidates], ["no_repo", [], []]);
  });

  it("is linked after the setup, when the owner adds it to the installation", async () => {
    await installed(false);
    app.installations.get(7)!.repos = [{ full_name: github.repo, private: true, default_branch: "main" }];
    assert.equal((await recheck()).data.codeRepo, null);
    publish({ entry: releaseEntry(NEXT, "a".repeat(64)) });
    assert.equal((await web("GET", "/api/version")).data.updates.mode, "enable");

    app.installations.get(7)!.repos.push({ full_name: COPY, private: true, default_branch: "main" });
    const status = await recheck();
    assert.deepEqual([status.data.step, status.data.repo, status.data.codeRepo], ["done", github.repo, COPY]);
    // The memory, already set up, is not opened to look for a copy.
    assert.equal(github.count("GET /contents/"), 0);
    assert.deepEqual((await web("GET", "/api/version")).data.updates, { mode: "app", repo: COPY, enableUrl: null, worker: "one-ai-memory" });

    // Removed from the installation: the link goes too.
    app.installations.get(7)!.repos.pop();
    assert.equal((await recheck()).data.codeRepo, null);
  });

  it("is told apart from other repositories, and picked by this Worker's name among several", async () => {
    const other = github.addCopy(await FakeCodeRepo.create("me/memory-worker", { ...OLD_FILES, "wrangler.jsonc": COPY_WRANGLER.replace("my-memory", "memory-worker") }));
    github.addCopy(await FakeCodeRepo.create("me/website", { "package.json": '{ "name": "website" }', "wrangler.jsonc": "{}" }));
    await installed(false);
    app.installations.get(7)!.repos.push(
      { full_name: "me/website", private: true, default_branch: "main" },
      { full_name: other.fullName, private: false, default_branch: "main" },
    );
    assert.equal((await recheck("https://memory-worker.me.workers.dev")).data.codeRepo, other.fullName);
    assert.equal((await recheck("https://elsewhere.example")).data.codeRepo, COPY);
    assert.equal(pickCopy([{ workerName: "a" }, { workerName: "B" }], "b.someone.workers.dev")?.workerName, "B");
  });

  it("stays linked when GitHub doesn't answer for it, and says so when it isn't linked yet", async (t) => {
    t.mock.method(console, "warn", () => undefined);
    const failing: FakeGitHub["fetch"] = (input, init) =>
      input.startsWith(`https://api.github.com/repos/${COPY}/contents/`) ? Promise.resolve(new Response("{}", { status: 502 })) : github.fetch(input, init);
    await installed(true, { codeWorker: "my-memory" });
    const linked = await recheck(BASE, failing);
    assert.deepEqual([linked.status, linked.data.step, linked.data.codeRepo, linked.data.error], [200, "done", COPY, null]);
    assert.equal((await readInstallation(kv))?.codeWorker, "my-memory");
    await installed(false);
    const unlinked = await recheck(BASE, failing);
    assert.deepEqual([unlinked.status, unlinked.data.step, unlinked.data.codeRepo, unlinked.data.error], [200, "done", null, "copy_check_failed"]);
    assert.equal((await readInstallation(kv))?.repo, github.repo);
    const again = await recheck();
    assert.deepEqual([again.data.codeRepo, again.data.error], [COPY, null]);
  });

  it("is never taken for the memory when GitHub can't tell what it is", async (t) => {
    t.mock.method(console, "warn", () => undefined);
    const failing: FakeGitHub["fetch"] = (input, init) =>
      input.startsWith(`https://api.github.com/repos/${COPY}/contents/`) ? Promise.resolve(new Response("{}", { status: 502 })) : github.fetch(input, init);
    // During the wizard, with the private copy as the only repository: nothing is chosen, nothing written.
    await atRepoStep([{ full_name: COPY, private: true, default_branch: "main" }]);
    const alone = await recheck(BASE, failing);
    assert.deepEqual([alone.status, alone.data.step, alone.data.repo, alone.data.repoCandidates, alone.data.error], [200, "repo", null, [], "copy_check_failed"]);
    // With the memory too: not chosen either, until GitHub answers about the copy.
    await atRepoStep([
      { full_name: COPY, private: true, default_branch: "main" },
      { full_name: github.repo, private: true, default_branch: "main" },
    ]);
    const both = await recheck(BASE, failing);
    assert.deepEqual([both.data.step, both.data.repo, both.data.error], ["repo", null, "copy_check_failed"]);
    assert.equal(github.commits.length, 1, "the memory was not seeded yet");
    assert.deepEqual(copy.calls.filter((c) => !c.startsWith("GET /contents/")), []);
    const answered = await recheck();
    assert.deepEqual([answered.data.step, answered.data.repo, answered.data.codeRepo, answered.data.error], ["connect", github.repo, COPY, null]);
    // Looking for the copy only ever reads it.
    assert.ok(app.scopes?.some((s) => s.repositories?.[0] === "one-ai-memory" && s.permissions.contents === "read"));
    assert.ok(!app.scopes?.some((s) => s.repositories?.[0] === "one-ai-memory" && s.permissions.contents === "write"));
  });

  it("is never seeded as the memory, even when offered as one", async () => {
    await writeInstallation(kv, {
      origin: BASE,
      lang: "en",
      createdAt: "2026-12-01T00:00:00Z",
      app: appCredentials(),
      owner: { id: "42", login: "me" },
      installationId: 7,
      repoCandidates: [COPY, github.repo],
    });
    const response = await handleSetup(
      new Request(`${BASE}/api/setup/repo`, {
        method: "POST",
        headers: { Cookie: cookie, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" },
        body: JSON.stringify({ repo: COPY }),
      }),
      env,
      { fetch: github.fetch },
    );
    assert.equal(response.status, 409);
    assert.deepEqual(copy.calls.filter((c) => !c.startsWith("GET /contents/")), []);
    assert.equal((await readInstallation(kv))?.repo, undefined);
  });

  it("opens at most eight repositories, and chooses no memory past them", async () => {
    const others = Array.from({ length: 9 }, (_, i) => ({ full_name: `me/private-${i}`, private: true, default_branch: "main" }));
    await atRepoStep([...others, { full_name: github.repo, private: true, default_branch: "main" }]);
    const status = await recheck();
    assert.deepEqual([status.data.step, status.data.repo, status.data.repoCandidates, status.data.error], ["repo", null, [], "too_many_repos"]);
  });

  it("never swaps the memory once the setup is done, and says when the app no longer sees it", async () => {
    await installed(true);
    app.installations.get(7)!.repos = [
      { full_name: "me/notes", private: true, default_branch: "main" },
      { full_name: COPY, private: true, default_branch: "main" },
    ];
    const status = await recheck();
    assert.deepEqual([status.data.step, status.data.repo, status.data.codeRepo, status.data.error], ["done", github.repo, COPY, "memory_missing"]);
    const inst = await readInstallation(kv);
    assert.deepEqual([inst?.repo, inst?.seeded], [github.repo, true]);
    assert.equal(github.count("PUT "), 0);
  });
});

describe("wrangler.jsonc", () => {
  it("keeps the format the update relies on (release.mjs checks it too)", () => {
    assert.equal(checkWranglerFormat(UPSTREAM_WRANGLER), null);
    assert.match(UPSTREAM_WRANGLER, /^ {4}\{ "binding": "OAUTH_KV" \}$/m);
    assert.match(checkWranglerFormat(UPSTREAM_WRANGLER.replace('"name": "one-ai-memory",', '"name":\n    "one-ai-memory",')) ?? "", /"name"/);
    assert.match(checkWranglerFormat(UPSTREAM_WRANGLER.replace('{ "binding": "OAUTH_KV" }', '{\n      "binding": "OAUTH_KV"\n    }')) ?? "", /OAUTH_KV/);
  });

  it("keeps the copy's KV namespace ids, routes and own variables", () => {
    const copy = `{
      "name": "my-memory",
      "routes": [{ "pattern": "memory.example.com", "custom_domain": true }],
      "kv_namespaces": [{ "binding": "OAUTH_KV", "id": "0123456789abcdef0123456789abcdef" }],
      "vars": { "OWNER_GITHUB_LOGIN": "Me", "PUBLIC_URL": "https://memory.example.com" },
    }`;
    const merged = parseWrangler(mergeWrangler(NEW_WRANGLER, copy))!;
    assert.equal(merged.name, "my-memory");
    assert.equal(merged.compatibility_date, "2027-01-15");
    assert.deepEqual(merged.kv_namespaces, [{ binding: "OAUTH_KV", id: "0123456789abcdef0123456789abcdef" }]);
    assert.deepEqual(merged.routes, [{ pattern: "memory.example.com", custom_domain: true }]);
    assert.deepEqual(merged.vars, { OWNER_GITHUB_LOGIN: "Me", PUBLIC_URL: "https://memory.example.com" });
    // Wrangler's own write-back (tabs, one key per line) is read the same way.
    const rewritten = '{\n\t"name": "my-memory",\n\t"kv_namespaces": [\n\t\t{\n\t\t\t"binding": "OAUTH_KV",\n\t\t\t"id": "fedcba9876543210fedcba9876543210"\n\t\t}\n\t]\n}';
    assert.deepEqual(parseWrangler(mergeWrangler(NEW_WRANGLER, rewritten))!.kv_namespaces, [{ binding: "OAUTH_KV", id: "fedcba9876543210fedcba9876543210" }]);
  });

  it("keeps upstream's name and OWNER_GITHUB_LOGIN on single lines the update can find", () => {
    // Guards the format the update relies on: changing exactly two lines changes exactly those two values.
    const merged = mergeWrangler(UPSTREAM_WRANGLER, '{ "name": "sentinel-name", "vars": { "OWNER_GITHUB_LOGIN": "sentinel-owner" } }');
    const upstream = JSON.parse(stripJsonc(UPSTREAM_WRANGLER));
    const after = JSON.parse(stripJsonc(merged));
    assert.deepEqual([after.name, after.vars.OWNER_GITHUB_LOGIN], ["sentinel-name", "sentinel-owner"]);
    assert.deepEqual({ ...after, name: upstream.name, vars: { ...after.vars, OWNER_GITHUB_LOGIN: upstream.vars.OWNER_GITHUB_LOGIN } }, upstream);
    const changed = merged.split("\n").filter((line, i) => line !== UPSTREAM_WRANGLER.split("\n")[i]);
    assert.equal(changed.length, 2);
    assert.match(UPSTREAM_WRANGLER, /^ {2}"name": "[^"]*",$/m);
    assert.match(UPSTREAM_WRANGLER, /^ {4}"OWNER_GITHUB_LOGIN": "[^"]*"$/m);
  });

  it("puts back the copy's values, whatever its formatting, and keeps upstream's when it can't find them", () => {
    assert.deepEqual(wranglerValues(COPY_WRANGLER), { name: "my-memory", owner: "Me" });
    const merged = mergeWrangler(NEW_WRANGLER, COPY_WRANGLER);
    assert.match(merged, /^ {2}"name": "my-memory",$/m);
    assert.match(merged, /^ {4}"OWNER_GITHUB_LOGIN": "Me"$/m);
    assert.match(merged, /"compatibility_date": "2027-01-15"/);
    assert.equal(mergeWrangler(NEW_WRANGLER, "not json {"), NEW_WRANGLER);
    assert.equal(mergeWrangler(NEW_WRANGLER, null), NEW_WRANGLER);
    assert.match(mergeWrangler(NEW_WRANGLER, '{ "name": "a\\"b" }'), /^ {2}"name": "a\\"b",$/m);
    assert.deepEqual(JSON.parse(stripJsonc('{ "a": "// not a comment", "b": "x,}", /* c */ "c": [1, 2,], }')), { a: "// not a comment", b: "x,}", c: [1, 2] });
  });
});

describe("one-click update", () => {
  it("commits the release to the owner's copy, keeping its own files and values", async () => {
    await installed();
    await publishNext();
    const head = copy.head;
    const result = await web("POST", "/api/update", { body: { version: NEXT } });
    assert.equal(result.status, 200, JSON.stringify(result.data));
    assert.deepEqual(result.data, { ok: true, target: NEXT, commit: copy.head, changed: 6, removed: 1 });

    const commit = copy.headCommit();
    assert.equal(commit.message, `Update One AI Memory to ${NEXT}\n\nvia: me · web`);
    assert.deepEqual(commit.author, { name: "me", email: "42+me@users.noreply.github.com" });
    assert.deepEqual(commit.parents, [head]);
    assert.equal(copy.text("src/index.ts"), "export default 2;\n");
    assert.equal(copy.text("src/new.ts"), NEW_FILES["src/new.ts"]);
    assert.deepEqual(copy.files().get("web/public/logo.png"), LOGO);
    assert.equal(copy.mode("scripts/update.mjs"), "100755");
    assert.equal(copy.files().has("src/old.ts"), false);
    assert.equal(copy.text("wrangler.jsonc"), mergeWrangler(NEW_WRANGLER, COPY_WRANGLER));
    // Never touched: the landing page, workflows, and what the owner added.
    for (const path of ["docs/index.html", ".github/workflows/ci.yml", "notes/mine.md"]) assert.equal(copy.text(path), OLD_FILES[path], path);
    assert.ok(copy.treeWrites.flat().every((e) => isManagedPath(e.path)));
    assert.ok(!copy.treeWrites.flat().some((e) => e.path === "README.md"), "unchanged files are not sent");
    // The token that wrote it could write only the copy.
    assert.deepEqual(app.scopes?.at(-1), { repositories: ["one-ai-memory"], permissions: { contents: "write", metadata: "read" } });

    const state = await web("GET", "/api/version");
    assert.deepEqual([state.data.pending?.target, state.data.pending?.commit], [NEXT, copy.head]);
    assert.equal(kv.ttls.get("update-pending:v1"), 24 * 3600);
    // Clicked again while Cloudflare deploys it: nothing left to change.
    const again = await web("POST", "/api/update", { body: { version: NEXT } });
    assert.deepEqual(again.data, { ok: true, upToDate: true });
  });

  it("refuses unknown versions, manual releases, and a copy that isn't linked", async () => {
    await installed();
    await publishNext({}, { manual: { en: "Move your secrets first.", it: "Sposta prima i segreti." } });
    const manual = await web("POST", "/api/update", { body: { version: NEXT } });
    assert.deepEqual([manual.status, manual.data.code], [409, "updateManual"]);
    const unknown = await web("POST", "/api/update", { body: { version: LATER } });
    assert.deepEqual([unknown.status, unknown.data.code], [404, "updateUnknown"]);
    assert.match(unknown.data.error, new RegExp(LATER.replace(/\./g, "\\.")));
    // Jumping over a release with manual steps would skip them.
    freshCheck();
    const later = await makeBundle(LATER, NEW_FILES);
    publish(
      { entry: releaseEntry(LATER, later.sha256), bundle: later },
      { entry: releaseEntry(NEXT, "a".repeat(64), { manual: { en: "Move your secrets first.", it: "Sposta prima i segreti." } }) },
    );
    const jump = await web("POST", "/api/update", { body: { version: LATER } });
    assert.deepEqual([jump.status, jump.data.code], [409, "updateManual"]);
    assert.match(jump.data.error, new RegExp(NEXT.replace(/\./g, "\\.")));
    assert.equal((await web("POST", "/api/update", { body: { version: "latest" } })).status, 400);
    assert.deepEqual((await web("POST", "/api/update", { body: { version: VERSION } })).data, { ok: true, upToDate: true });
    await installed(false);
    assert.equal((await web("POST", "/api/update", { body: { version: NEXT } })).data.code, "updateNotLinked");
    assert.equal(copyWrites(), 0);
  });

  it("refuses a bundle whose sha256 is not the announced one, or that can't be downloaded", async () => {
    await installed();
    github.web.set(VERSION_URL, { body: JSON.stringify({ schema: 1, latest: NEXT, releases: [releaseEntry(NEXT, "a".repeat(64))] }) });
    const missing = await web("POST", "/api/update", { body: { version: NEXT } });
    assert.deepEqual([missing.status, missing.data.code], [502, "updateBundle"]);
    freshCheck();
    const bundle = await makeBundle(NEXT, NEW_FILES);
    const other = await makeBundle(NEXT, { ...NEW_FILES, "src/index.ts": "export default 'tampered';\n" });
    publish({ entry: releaseEntry(NEXT, bundle.sha256), bundle: other });
    const refused = await web("POST", "/api/update", { body: { version: NEXT } });
    assert.deepEqual([refused.status, refused.data.code], [502, "updateBundle"]);
    assert.deepEqual(copy.calls, []);
  });

  it("refuses bundles with unsafe or unmanaged paths, and writes nothing", async () => {
    await installed();
    const cases: Array<[RegExp, Parameters<typeof makeBundle>[2], Record<string, string>?]> = [
      [/Refused path.*\.github\/workflows\/evil\.yml/, {}, { ".github/workflows/evil.yml": "on: push\n" }],
      [/Refused path.*docs\/index\.html/, {}, { "docs/index.html": "<p>replaced</p>\n" }],
      [/Refused path.*design\//, {}, { "design/one-ai-memory.figcraft": "x" }],
      [/Refused path.*\.\.\/outside\.ts/, {}, { "../outside.ts": "x" }],
      [/Refused path.*\/etc\/passwd/, {}, { "/etc/passwd": "x" }],
      [/Refused path.*src\/\.git\/config/, {}, { "src/.git/config": "x" }],
      [/Refused path.*"docs"/, {}, { docs: "a file where the website's folder is" }],
      [/Refused path.*"DESIGN"/, {}, { DESIGN: "x" }],
      [/Refused path.*"\.github"/, {}, { ".github": "x" }],
      [/Unexpected file.*src\/unlisted\.ts/, { extra: { "src/unlisted.ts": "x" } }],
      [/missing from the bundle/, { edit: (r) => (r.files["src/ghost.ts"] = { sha: "0".repeat(40), mode: "100644" }) }],
      [/Refused removed path.*\.github\/workflows/, { removed: [".github/workflows/ci.yml"] }],
      [/Refused removed path.*docs\/index\.html/, { removed: ["docs/index.html"] }],
      [/Invalid sha or mode for src\/index\.ts/, { modes: { "src/index.ts": "120000" } }],
      [/is not the one of/, { edit: (r) => (r.version = LATER) }],
    ];
    // Each bundle is refused for its own reason, not because of an earlier one.
    const warnings: string[] = [];
    const warn = console.warn;
    console.warn = (...args: unknown[]) => void warnings.push(args.map(String).join(" "));
    try {
      for (const [reason, options, files] of cases) {
        freshCheck();
        const bundle = await makeBundle(NEXT, { ...NEW_FILES, ...files }, options);
        publish({ entry: releaseEntry(NEXT, bundle.sha256), bundle });
        const refused = await web("POST", "/api/update", { body: { version: NEXT } });
        assert.deepEqual([refused.status, refused.data.code], [502, "updateBundle"], String(reason));
        assert.match(warnings.at(-1) ?? "", reason);
      }
      // The release json must come first.
      freshCheck();
      const late = await gzip(buildTar([{ path: "README.md", bytes: utf8("# x\n") }, { path: RELEASE_FILE, bytes: utf8("{}") }]));
      publish({ entry: releaseEntry(NEXT, await sha256Hex(late)), bundle: { bytes: late, sha256: "" } });
      assert.equal((await web("POST", "/api/update", { body: { version: NEXT } })).data.code, "updateBundle");
      assert.match(warnings.at(-1) ?? "", /does not start with one-ai-memory-release\.json/);
    } finally {
      console.warn = warn;
    }
    assert.equal(copyWrites(), 0);
    assert.equal(copy.headCommit().message, "source repo import");
    assert.ok(isSafePath("src/a.ts") && !isSafePath("a//b") && !isSafePath("a\\b") && !isSafePath("./a"));
    assert.ok(isManagedPath("docsy/a.md") && isManagedPath("web/docs/a.ts") && !isManagedPath("Docs/x") && !isManagedPath(".GitHub"));
  });

  it("starts again once when the branch moves during the update, then gives up", async () => {
    await installed();
    await publishNext();
    let pushes = 0;
    copy.beforeRefUpdate = async () => {
      if (pushes++ === 0) await copy.push({ "notes/later.md": "# Pushed meanwhile\n" });
    };
    const result = await web("POST", "/api/update", { body: { version: NEXT } });
    assert.equal(result.status, 200, JSON.stringify(result.data));
    const external = copy.headCommit().parents[0]!;
    assert.equal(copy.commits.get(external)?.message, "Someone else's change");
    assert.equal(copy.text("notes/later.md"), "# Pushed meanwhile\n");
    assert.equal(copy.text("src/index.ts"), "export default 2;\n");
    // The binary file was uploaded once, the wrangler.jsonc read once.
    assert.equal(copy.calls.filter((c) => c === "POST /git/blobs").length, 1);
    assert.equal(copy.calls.filter((c) => c.startsWith("GET /git/blobs/")).length, 1);

    // Someone keeps pushing: the update stops after the second try.
    const fresh = github.addCopy(await FakeCodeRepo.create(COPY, OLD_FILES));
    fresh.beforeRefUpdate = async () => {
      await fresh.push({ "notes/busy.md": `# ${Math.random()}\n` });
    };
    const moved = await web("POST", "/api/update", { body: { version: NEXT } });
    assert.deepEqual([moved.status, moved.data.code], [409, "updateMoved"]);
    assert.equal(fresh.calls.filter((c) => c.startsWith("PATCH")).length, 2);
    assert.equal(fresh.headCommit().message, "Someone else's change");
  });

  it("stays within the Free plan's 50 subrequests, and refuses a release with too many binary changes", async (t) => {
    await installed();
    const binaries = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, i) => [`web/public/img-${i}.png`, new Uint8Array([0, 0xff, i])]));
    let bundle = await makeBundle(NEXT, { ...NEW_FILES, ...binaries(29) }, { removed: ["src/old.ts"] });
    publish({ entry: releaseEntry(NEXT, bundle.sha256), bundle });
    let pushed = false;
    copy.beforeRefUpdate = async () => {
      if (!pushed) await copy.push({ "notes/x.md": "x\n" });
      pushed = true;
    };
    let requests = 0;
    const counting: FakeGitHub["fetch"] = (input, init) => {
      requests++;
      return github.fetch(input, init);
    };
    // Worst case: nothing cached (version list, token), 30 binary files, and one restart.
    const result = await web("POST", "/api/update", { body: { version: NEXT }, fetch: counting });
    assert.equal(result.status, 200, JSON.stringify(result.data));
    assert.equal(copy.calls.filter((c) => c === "POST /git/blobs").length, 30);
    assert.ok(requests <= 50, `${requests} subrequests`);
    t.diagnostic(`${requests} subrequests in the worst case`);

    freshCheck();
    const big = github.addCopy(await FakeCodeRepo.create(COPY, OLD_FILES));
    bundle = await makeBundle(NEXT, { ...NEW_FILES, ...binaries(30) });
    publish({ entry: releaseEntry(NEXT, bundle.sha256), bundle });
    const refused = await web("POST", "/api/update", { body: { version: NEXT } });
    assert.deepEqual([refused.status, refused.data.code], [413, "updateTooLarge"]);
    assert.match(refused.data.error, /31/);
    assert.deepEqual(big.calls.filter((c) => !c.startsWith("GET ")), []);
  });

  it("follows a renamed branch, and says when the branch is protected", async (t) => {
    t.mock.method(console, "warn", () => undefined);
    await installed(true, { codeBranch: "master" });
    await publishNext();
    const gone = await web("POST", "/api/update", { body: { version: NEXT } });
    assert.deepEqual([gone.status, gone.data.code, gone.data.branch], [409, "updateBranchGone", "master"]);
    assert.equal((await readInstallation(kv))?.codeBranch, "main", "the copy's current default branch, for the next try");
    copy.protectedBranch = true;
    const blocked = await web("POST", "/api/update", { body: { version: NEXT } });
    assert.deepEqual([blocked.status, blocked.data.code, blocked.data.branch], [409, "updateProtected", "main"]);
    assert.equal(copy.calls.filter((c) => c.startsWith("PATCH")).length, 1, "a protected branch is not tried twice");
    copy.protectedBranch = false;
    assert.equal((await web("POST", "/api/update", { body: { version: NEXT } })).status, 200);
  });

  it("refuses to merge a wrangler.jsonc whose Worker name it can't keep", async (t) => {
    t.mock.method(console, "warn", () => undefined);
    await installed();
    await publishNext();
    await copy.push({ "wrangler.jsonc": '{ "name": "my-memory" /* unterminated' });
    const refused = await web("POST", "/api/update", { body: { version: NEXT } });
    assert.deepEqual([refused.status, refused.data.code], [409, "updateWrangler"]);
    // Upstream's format broke: the copy's name would not land.
    freshCheck();
    await copy.push({ "wrangler.jsonc": COPY_WRANGLER });
    const broken = await makeBundle(NEXT, { ...NEW_FILES, "wrangler.jsonc": NEW_WRANGLER.replace('"name": "one-ai-memory",', '"name":"one-ai-memory",') });
    publish({ entry: releaseEntry(NEXT, broken.sha256), bundle: broken });
    assert.equal((await web("POST", "/api/update", { body: { version: NEXT } })).data.code, "updateWrangler");
    assert.equal(copy.treeWrites.length, 0);
  });

  it("never writes to the memory repository, even if it were linked as the copy", async () => {
    await installed(true, { codeRepo: github.repo });
    await publishNext();
    const refused = await web("POST", "/api/update", { body: { version: NEXT } });
    assert.deepEqual([refused.status, refused.data.code], [409, "updateNotLinked"]);
    assert.equal(github.count("PUT "), 0);
  });

  it("stops cleanly when GitHub takes too long, and when the bundle was published again", async (t) => {
    t.mock.method(console, "warn", () => undefined);
    await installed();
    await publishNext();
    const slow: FakeGitHub["fetch"] = (input, init) =>
      input.includes("/git/trees/") ? Promise.reject(new DOMException("The operation timed out.", "TimeoutError")) : github.fetch(input, init);
    const timedOut = await web("POST", "/api/update", { body: { version: NEXT }, fetch: slow });
    assert.deepEqual([timedOut.status, timedOut.data.code], [504, "updateTimeout"]);
    assert.equal(copyWrites(), 0);

    // The release asset was replaced (and version.json with it) after this isolate read version.json.
    const again = await makeBundle(NEXT, { ...NEW_FILES, "README.md": "# One AI Memory, again\n" }, { removed: ["src/old.ts"] });
    forgetUpdateCheck(); // a new isolate: the old list is still in KV, and fresh
    github.web.set(bundleUrl(NEXT), { body: again.bytes });
    github.web.set(VERSION_URL, { body: JSON.stringify({ schema: 1, latest: NEXT, releases: [releaseEntry(NEXT, again.sha256)] }) });
    const result = await web("POST", "/api/update", { body: { version: NEXT } });
    assert.equal(result.status, 200, JSON.stringify(result.data));
    assert.equal(copy.text("README.md"), "# One AI Memory, again\n");
  });

  it("reports success when the update went through but KV refused to remember it", async () => {
    await installed();
    await publishNext();
    const put = kv.put.bind(kv);
    kv.put = async (key, value, options) => {
      if (key === "update-pending:v1") throw new Error("KV put() limit exceeded for the day.");
      return put(key, value, options);
    };
    const warn = console.warn;
    console.warn = () => undefined;
    try {
      const result = await web("POST", "/api/update", { body: { version: NEXT } });
      assert.deepEqual([result.status, result.data.target, result.data.commit], [200, NEXT, copy.head]);
    } finally {
      console.warn = warn;
    }
  });

  it("reads downloads and inflates bundles only up to a size", async () => {
    const big = new Uint8Array(5000).fill(65);
    assert.deepEqual(await gunzipAtMost(await gzip(big), 5000), big);
    await assert.rejects(gunzipAtMost(await gzip(big), 4999), TooLargeError);
    await assert.rejects(readAtMost(new Response(big).body, 100), TooLargeError);
    assert.equal((await readAtMost(null, 10)).length, 0);
  });

  it("says clearly when the copy is too large to list, or GitHub refuses it", async () => {
    await installed();
    await publishNext();
    copy.truncated = true;
    assert.equal((await web("POST", "/api/update", { body: { version: NEXT } })).data.code, "updateTreeTooBig");
    copy.truncated = false;
    app.installations.get(7)!.repos.pop(); // the copy was removed from the installation
    forgetTokens();
    for (const key of [...kv.data.keys()]) if (key.startsWith("github-app-token:")) kv.data.delete(key);
    const refused = await web("POST", "/api/update", { body: { version: NEXT } });
    assert.deepEqual([refused.status, refused.data.code, refused.data.repo], [502, "updateRefused", COPY]);
    assert.equal(copyWrites(), 0);
  });
});

// ---- end to end ------------------------------------------------------------------------------

/** scripts/bundle.mjs, as the release script uses it. */
type BuildBundle = (options: { version: string; cwd: string; earlierRefs?: string[]; overrides?: Record<string, Uint8Array> }) => {
  bytes: Uint8Array;
  sha256: string;
  manifest: { version: string; files: Record<string, { sha: string; mode: string }>; removed: string[] };
  files: Array<{ path: string; mode: string; sha: string; bytes: Uint8Array }>;
};

describe("end to end", () => {
  it("links the owner's copy, then updates it to a release bundle built from this repository's HEAD", async (t) => {
    if (spawnSync("git", ["rev-parse", "--verify", "HEAD"], { cwd: ROOT }).status !== 0) return t.skip("not a git checkout");
    const { buildBundle } = (await import("../scripts/bundle.mjs")) as { buildBundle: BuildBundle };
    const gitBytes = (...args: string[]) => new Uint8Array(spawnSync("git", args, { cwd: ROOT, maxBuffer: 1 << 26 }).stdout);

    // ---- the release: HEAD's managed files, as `npm run release` packs them ----
    // The version bump (not committed), a new binary file, and as "removed" the managed files
    // of the first commit that HEAD no longer has (none in a shallow clone).
    const firstCommit = fromUtf8(gitBytes("rev-list", "--max-parents=0", "HEAD")).trim().split("\n")[0]!;
    const headPackage = fromUtf8(gitBytes("show", "HEAD:package.json"));
    const ICON = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0xfe, 0x80, 0x00, 0x01]);
    const built = buildBundle({
      version: NEXT,
      cwd: ROOT,
      earlierRefs: [firstCommit],
      overrides: { "package.json": utf8(headPackage.replace(/"version": "[^"]+"/, `"version": "${NEXT}"`)), "web/public/icon-512.png": ICON },
    });
    const release = new Map(built.files.map((f) => [f.path, f]));
    for (const path of ["package.json", "wrangler.jsonc", "README.md", "src/index.ts", "src/tar.ts", "scripts/setup.mjs"]) {
      assert.ok(release.has(path), `${path} is in the release`);
    }
    assert.ok(![...release.keys()].some((path) => /^(docs|design|\.github)\//.test(path)), "docs/, design/ and .github/ are not in the release");
    const upstreamWrangler = fromUtf8(release.get("wrangler.jsonc")!.bytes);
    publish({
      entry: releaseEntry(NEXT, built.sha256, { notes: { en: ["One-click updates."], it: ["Aggiornamenti con un clic."] } }),
      bundle: { bytes: new Uint8Array(built.bytes), sha256: built.sha256 },
    });

    // ---- the owner's copy: made by the Deploy button from the running version, changed since ----
    const withValues = (text: string, name: string, owner: string) =>
      text.replace(/"name": "[^"]*"/, `"name": "${name}"`).replace(/"OWNER_GITHUB_LOGIN": "[^"]*"/, `"OWNER_GITHUB_LOGIN": "${owner}"`);
    const copyWrangler = withValues(upstreamWrangler, "andrea-memory", "Andrea").replace(/"compatibility_date": "[^"]*"/, `"compatibility_date": "2026-06-01"`);
    const files: Record<string, string | Uint8Array> = Object.fromEntries(built.files.map((f) => [f.path, f.bytes]));
    const modes: Record<string, string> = Object.fromEntries(built.files.map((f) => [f.path, f.mode]));
    files["package.json"] = headPackage;
    files["wrangler.jsonc"] = copyWrangler;
    files["README.md"] = "# One AI Memory\n\nAn older README.\n";
    files["src/index.ts"] = `// The owner's own edit: replaced by the update, GitHub keeps it in the history.\n${fromUtf8(release.get("src/index.ts")!.bytes)}`;
    modes["scripts/setup.mjs"] = "100755";
    delete files["src/tar.ts"]; // new in the release
    delete files["web/public/icon-512.png"]; // new in the release, and not text
    for (const path of built.manifest.removed) files[path] = `An older release's ${path}\n`;
    // Never touched by an update: the website and GitHub's settings of the copy, and what the owner added.
    const own: Record<string, string> = {
      "docs/index.html": "<p>My own landing page</p>\n",
      "docs/version.json": `{"schema":1,"latest":null,"releases":[]}\n`,
      ".github/workflows/notify.yml": "on: push\njobs: {}\n",
      "design/sketch.txt": "my sketches\n",
      "notes/ideas.md": "# Ideas\n\nA file I added to my copy.\n",
    };
    const mine = github.addCopy(await FakeCodeRepo.create(COPY, { ...files, ...own }, modes));
    const imported = mine.head;

    // ---- one-click updates are off until the owner adds the copy to the GitHub App ----
    await installed(false);
    const before = await web("GET", "/api/version");
    assert.deepEqual(before.data.updates, { mode: "enable", repo: null, enableUrl: "https://github.com/settings/installations/7", worker: "one-ai-memory" });
    assert.deepEqual([before.data.current, before.data.latest, before.data.behind], [VERSION, NEXT, true]);
    assert.deepEqual(before.data.releases.map((r: { version: string; notes: string[] }) => [r.version, r.notes]), [[NEXT, ["One-click updates."]]]);
    assert.equal((await web("POST", "/api/update", { body: { version: NEXT } })).data.code, "updateNotLinked");

    // GitHub sends the owner back after the copy was added; the page asks the server to look again.
    const back = await handleSetup(new Request(`${BASE}/setup/installed?installation_id=7&setup_action=update`), env, { fetch: github.fetch });
    assert.deepEqual([back.status, back.headers.get("Location")], [302, "/?installation_id=7&setup_action=update"]);
    const linked = await recheck();
    assert.equal(linked.status, 200, JSON.stringify(linked.data));
    assert.deepEqual([linked.data.codeRepo, linked.data.repo, linked.data.publicRepos, linked.data.error], [COPY, github.repo, [], null]);
    assert.deepEqual((await web("GET", "/api/version")).data.updates, { mode: "app", repo: COPY, enableUrl: null, worker: "one-ai-memory" });

    // ---- the update ----
    const result = await web("POST", "/api/update", { body: { version: NEXT } });
    assert.equal(result.status, 200, JSON.stringify(result.data));
    assert.deepEqual(result.data, { ok: true, target: NEXT, commit: mine.head, changed: 7, removed: built.manifest.removed.length });

    // One commit on the copy's branch, by the owner, saying what it is.
    const commit = mine.headCommit();
    assert.deepEqual(commit.parents, [imported]);
    assert.equal(commit.message, `Update One AI Memory to ${NEXT}\n\nvia: me · web`);
    assert.deepEqual(commit.author, { name: "me", email: "42+me@users.noreply.github.com" });

    // Every managed file is the release's, bytes and mode; wrangler.jsonc too, but for the copy's own two values.
    const after = mine.files();
    for (const file of built.files) {
      if (file.path === "wrangler.jsonc") continue;
      assert.deepEqual(new Uint8Array(after.get(file.path) ?? []), new Uint8Array(file.bytes), file.path);
      assert.equal(mine.mode(file.path), file.mode, `${file.path} mode`);
    }
    assert.equal(mine.text("wrangler.jsonc"), withValues(upstreamWrangler, "andrea-memory", "Andrea"));
    assert.deepEqual(wranglerValues(mine.text("wrangler.jsonc")!), { name: "andrea-memory", owner: "Andrea" });
    // The files earlier releases had are gone; the copy's own files are as they were, and nothing else is there.
    for (const path of built.manifest.removed) assert.equal(after.has(path), false, `${path} is removed`);
    for (const [path, content] of Object.entries(own)) assert.equal(mine.text(path), content, `${path} is untouched`);
    assert.deepEqual([...after.keys()].sort(), [...release.keys(), ...Object.keys(own)].sort());

    // Only what differed was sent: text as content, the binary file as a blob uploaded first.
    const written = mine.treeWrites.flat();
    assert.equal(mine.treeWrites.length, 1);
    assert.deepEqual(
      written.filter((e) => e.sha !== null).map((e) => e.path).sort(),
      ["README.md", "package.json", "scripts/setup.mjs", "src/index.ts", "src/tar.ts", "web/public/icon-512.png", "wrangler.jsonc"],
    );
    assert.deepEqual(written.filter((e) => e.sha === null).map((e) => e.path).sort(), [...built.manifest.removed].sort());
    assert.ok(written.every((e) => isManagedPath(e.path)));
    assert.equal(written.find((e) => e.path === "web/public/icon-512.png")?.sha, release.get("web/public/icon-512.png")!.sha);
    assert.ok(written.filter((e) => e.path !== "web/public/icon-512.png" && e.sha !== null).every((e) => typeof e.content === "string"));
    assert.equal(mine.calls.filter((c) => c === "POST /git/blobs").length, 1);

    // ---- Cloudflare is publishing it ----
    const pending = await web("GET", "/api/version");
    assert.deepEqual([pending.data.pending?.target, pending.data.pending?.commit, pending.data.behind], [NEXT, mine.head, true]);
    assert.equal(kv.ttls.get("update-pending:v1"), 24 * 3600);
    // Clicked again meanwhile: the copy already has it.
    assert.deepEqual((await web("POST", "/api/update", { body: { version: NEXT } })).data, { ok: true, upToDate: true });
    assert.equal(mine.head, commit.sha);

    // Published: the Worker runs the new version, the update is no longer pending, nothing newer is out.
    const rt = { mode: "wizard" as const, installation: await readInstallation(kv) };
    const deployed = await versionState(kv, rt, "en", github.fetch, { current: NEXT });
    assert.deepEqual([deployed.current, deployed.behind, deployed.releases, deployed.pending], [NEXT, false, [], null]);
    assert.equal(kv.data.has("update-pending:v1"), false);
  });
});
