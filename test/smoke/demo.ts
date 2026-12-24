/**
 * Local demo of the web interface in the real Workers runtime, with sample
 * notes, connections and history, and no account or secret: GitHub, KV and
 * the OAuth grant store are in memory. Never deployed.
 *   npm run demo   then open http://localhost:8790/login
 *
 * The setup wizard can be previewed too, one step at a time:
 *   http://localhost:8790/api/demo/setup/<step>   github, owner-missing, gone, wrong, failed,
 *                                             signin, repo, all, public, choose, profile, connect
 *   http://localhost:8790/api/demo/app        back to the configured app
 *
 * Two newer versions are announced. What Settings (and the other pages) show about them:
 *   http://localhost:8790/api/demo/version/<state>   current, available, security, manual,
 *                                             updating, slow, enable, terminal (the demo's own: a
 *                                             manual setup), failed
 * With available or security, "Update" pretends to push the release, and the demo
 * "deploys" it 20 seconds later. With enable, "Done, check" (or GitHub's return,
 * /setup/installed?installation_id=7&setup_action=update) links the copy of the project.
 */

import type { VersionStatus } from "../../src/api-types.ts";
import type { Env, WebEnv } from "../../src/env.ts";
import { type MessageKey, pickLang, t } from "../../src/i18n.ts";
import { handleMcp, handleTokenMcp, tokenRequest } from "../../src/mcp.ts";
import { handleSetup, isSetupRoute } from "../../src/setup/index.ts";
import { compareVersions, parseVersion } from "../../src/release-format.ts";
import { VERSION, VERSION_URL } from "../../src/version.ts";
import { json } from "../../src/http.ts";
import { createSession } from "../../src/session.ts";
import { COUNTING } from "../../src/usage.ts";
import { handleWeb, isWebRoute } from "../../src/web/index.ts";
import type { SearchEngine, SemanticDeps } from "../../src/semantic/engine.ts";
import { FakeGitHub, FakeKV, fakeEmbedder } from "../helpers.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const at = (msAgo: number) => new Date(Date.now() - msAgo).toISOString().replace(/\.\d+Z$/, "Z");
const via = (subject: string, label: string, client: string) => `${subject}\n\nvia: ${label} · ${client}`;

const github = new FakeGitHub();
const kv = new FakeKV();
/**
 * Search by meaning with a fake embedder: the demo has no Workers AI (and needs no
 * Cloudflare sign-in). demo-worker.ts passes the WebAssembly module; without it
 * (test/demo.test.ts, in Node) the demo searches by keyword only.
 */
let semantic: SemanticDeps | undefined;
export function useSearchEngine(engine: SearchEngine): void {
  semantic = { engine, embed: fakeEmbedder().embed };
}

function commit(path: string, content: string, msAgo: number, message: string, author: string): void {
  github.now = at(msAgo);
  github.externalEdit(path, content, message, author);
}

const CONTEXT = `# About me

- Name: Andrea
- Work: mobile and web app developer
- Answer language: English

## Global rules

They apply to every assistant and every conversation.

### Answers

- Answer in English. Why: it is my working language.

### Memory

- Do not store sensitive data in the memory.

### Code

- Before proposing code, read the project's rules.

## Active projects

- [String Tuner](projects/string-tuner.md): microphone calibration on Android.
- [Plant Care](projects/plant-care.md): watering reminders.

## Memory map

| What | Where |
|---|---|
| Who I am, global rules | \`context.md\` (only I edit it) |
| A project | \`projects/<name>.md\` |
| Reusable lessons | \`lessons.md\` |
| Rule proposals | \`proposals.md\` |
| Session notes | \`journal/YYYY-MM.md\` |
`;

const TUNER = `# String Tuner

A tuner for guitar and bass, accurate to the cent, for Android and the web.

## Project rules

- Use pnpm, not npm. When: installing and building. Why: the lockfile is pnpm.
- The reference frequencies live in \`src/tuning.ts\`. When: changing the tunings.

## Status

Pitch detection is complete and tested on desktop. Microphone calibration on Android is still missing: the signal arrives late there.

> **Note from Claude Code:** the measured delay ranges from 35 to 48 ms depending on the device: calibrate it at startup.

## Next steps

- [x] Test on Pixel 8 and Galaxy S24
- [ ] Calibrate the microphone delay on Android
- [ ] Publish the beta on the Play Store
`;

/** proposals.md holding the given entries, newest first. */
const proposals = (...entries: string[]) => `# Rule proposals

Assistants cannot change \`context.md\`: when a global rule should be added or changed, they propose it here.
${entries.join("")}`;
const entry = (msAgo: number, who: string, lines: string) => `\n### ${at(msAgo).slice(0, 10)} · ${who}\n\n${lines}`;
const TYPESCRIPT = () =>
  entry(3 * HOUR, "ChatGPT", "- Rule: When you write code for my projects, use TypeScript instead of JavaScript\n- Where: `context.md`\n- When: every time you write code\n- Why: the active projects are in TypeScript\n");
const CONCISE = () => entry(DAY, "Claude work", "- Rule: Answer concisely: the answer first, then the details only if needed\n- When: always\n");
// Two proposals already decided this month, so the Proposals page shows some history.
const READ_RULES = () => entry(20 * HOUR, "Claude Code", "- Rule: Before proposing code, read the project's rules\n- Where: `context.md`\n");
const TABS = () => entry(19 * HOUR, "ChatGPT", "- Rule: Indent code with tabs\n- Where: `context.md`\n- Why: it is my editor's default\n");
// A change and a removal of global rules, waiting too.
const ENGLISH = () =>
  entry(HOUR, "Claude Code", "- Rule: Answer in English; write code, comments and commits in English too\n- Replaces: Answer in English.\n- Where: `context.md`\n- Why: the repositories are in English\n");
const SENSITIVE = () => entry(HOUR, "Claude personal", "- Remove: Do not store sensitive data in the memory.\n- Where: `context.md`\n- Why: the server already blocks it\n");


interface DemoGrant {
  id: string;
  clientId: string;
  userId: string;
  scope: string[];
  metadata: Record<string, string>;
  createdAt: number;
}

let grants: DemoGrant[] = [];

/** Workers freeze the clock outside requests: the sample data is created on the first one. */
let seeded = false;
function seed(): void {
  if (seeded) return;
  seeded = true;
  github.tokenExpiration = new Date(Date.now() + 12 * DAY).toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC");
  commit("context.md", CONTEXT.replace("- Before proposing code, read the project's rules.\n", ""), 40 * DAY, "First version of the memory", "Andrea");
  commit("projects/_template.md", "# Project name\n\nOne line on what it does.\n\n## Project rules\n\n## Status\n\n## Next steps\n", 40 * DAY, "Project template", "Andrea");
  commit("projects/string-tuner.md", TUNER.replace("\n## Project rules\n\n- Use pnpm, not npm. When: installing and building. Why: the lockfile is pnpm.\n", "\n## Project rules\n"), 6 * DAY, via("Create the project note", "ChatGPT", "ChatGPT"), "ChatGPT");
  commit("lessons.md", "# Lessons learned\n\n### 2026-11-20 · Claude Code\n\nAudioRecord on Android: the minimum buffer is not enough, use twice that.\n\n### 2026-11-28 · ChatGPT\n\nGradle: clear the cache after changing the JDK version.\n", 5 * DAY, via("Add a lesson about Gradle", "ChatGPT", "ChatGPT"), "ChatGPT");
  commit("projects/one-ai-memory.md", "# One AI Memory\n\nOne shared memory for all my AI assistants.\n\n## Status\n\nMCP server and web interface ready.\n", 3 * DAY, via("Update the status", "Claude personal", "Claude"), "Claude personal");
  commit("journal/2026-12.md", "# Journal, December 2026\n\n### 2026-12-01 · Claude work\n\nSession on String Tuner's microphone.\n", 2 * DAY, via("Session notes", "Claude work", "Claude"), "Claude work");
  commit("projects/string-tuner.md", TUNER.replace("\n> **Note from Claude Code:** the measured delay ranges from 35 to 48 ms depending on the device: calibrate it at startup.\n", "\n"), 2 * DAY, via("Add the pnpm rule", "ChatGPT", "ChatGPT"), "ChatGPT");
  commit("projects/string-tuner.md", TUNER.replace("- [x] Test", "- [ ] Test"), DAY + 3 * HOUR, via("Add the note on the delay", "Claude Code", "claude-code"), "Claude Code");
  commit("projects/plant-care.md", "# Plant Care\n\nWatering reminders for houseplants, with photos and a calendar.\n\n## Project rules\n\n- Use Expo for the builds. Why: iOS is needed too.\n\n## Status\n\nPaused until January.\n", DAY + 2 * HOUR, via("Pause the project", "ChatGPT", "ChatGPT"), "ChatGPT");
  commit("proposals.md", proposals(CONCISE()), DAY, via("Propose a rule about concise answers", "Claude work", "Claude"), "Claude work");
  commit("proposals.md", proposals(READ_RULES(), CONCISE()), 20 * HOUR, via("Propose a rule about project rules", "Claude Code", "claude-code"), "Claude Code");
  commit("proposals.md", proposals(TABS(), READ_RULES(), CONCISE()), 19 * HOUR, via("Propose a rule about indentation", "ChatGPT", "ChatGPT"), "ChatGPT");
  // Approved and discarded in the web interface: commits under the user's name, as the real routes make them.
  commit("context.md", CONTEXT, 6 * HOUR, "New rule: Before proposing code, read the project's rules.", "Andrea");
  commit("proposals.md", proposals(TABS(), CONCISE()), 6 * HOUR, "Proposal approved: Before proposing code, read the project's rules.", "Andrea");
  commit("proposals.md", proposals(CONCISE()), 5 * HOUR, "Proposal discarded: Indent code with tabs\n\nReason: My editor uses spaces.", "Andrea");
  commit("proposals.md", proposals(TYPESCRIPT(), CONCISE()), 3 * HOUR, via("Propose a rule about TypeScript", "ChatGPT", "ChatGPT"), "ChatGPT");
  commit("proposals.md", proposals(ENGLISH(), SENSITIVE(), TYPESCRIPT(), CONCISE()), HOUR, via("Propose changes to two global rules", "Claude Code", "claude-code"), "Claude Code");
  commit("projects/string-tuner.md", TUNER, HOUR / 2, via("Update the status after the tests", "Claude work", "Claude"), "Claude work");
  github.now = at(0);
  announce();
  grants = [
    ["g1", "Claude work", "Claude", true, 2 * 60_000, [1, 0, 2, 3, 1, 2, 4, 1, 2, 5, 6, 3, 7, 8], [18, 17, 16, 9]],
    ["g2", "Claude personal", "Claude", true, DAY, [0, 1, 2, 0, 1, 2, 0, 0, 1, 2, 0, 1, 0, 0], [6, 6, 6, 2]],
    ["g3", "ChatGPT", "ChatGPT", true, 3 * HOUR, [1, 2, 3, 3, 2, 4, 3, 5, 4, 5, 6, 4, 6, 0], [11, 6, 5, 3]],
    ["g4", "Gemini CLI", "gemini-cli", false, 3 * DAY, [0, 1, 0, 2, 1, 0, 2, 1, 0, 1, 2, 0, 0, 0], [4, 4, 4, 0]],
    ["g5", "Claude Code", "claude-code", true, 5 * 60_000, [2, 3, 4, 3, 5, 6, 4, 6, 7, 5, 7, 8, 6, 0], [23, 23, 22, 14]],
  ].map(([id, label, clientName, write, lastAgo, days, chats]) => {
    const connectionId = `conn-${id}`;
    const record: Record<string, number> = {};
    (days as number[]).forEach((count, i) => {
      if (count) record[new Date(Date.now() - (13 - i) * DAY).toISOString().slice(0, 10)] = count;
    });
    // Two weeks of chats, all counted on the first day: only their sum shows.
    const [count, loaded, first, saved] = chats as number[];
    const counted = { [new Date(Date.now() - 13 * DAY).toISOString().slice(0, 10)]: { chats: count, loaded, first, saved } };
    void kv.put(`usage:v1:${connectionId}`, JSON.stringify({ last: at(lastAgo as number), days: record, chats: counted, lastLoaded: at(lastAgo as number), counting: COUNTING }));
    return {
      id: id as string,
      clientId: `client-${id}`,
      userId: "42",
      scope: write ? ["memory:read", "memory:write"] : ["memory:read"],
      metadata: { label: label as string, clientName: clientName as string, connectionId },
      createdAt: Math.floor((Date.now() - 20 * DAY) / 1000),
    };
  });
  // A cloud agent's token connection. Its token was shown once and is gone, so the
  // demo can't call with it; a token created in the demo works on /mcp.
  const tokenId = "conn-t1";
  const tokenCreated = at(9 * DAY);
  void kv.put("token:v1:demo", JSON.stringify({ connectionId: tokenId, label: "Codex cloud", githubId: "42", login: "andrea", createdAt: tokenCreated, renewedAt: at(HOUR) }));
  void kv.put("tokens:v1", JSON.stringify([{ connectionId: tokenId, hash: "demo", createdAt: tokenCreated }]));
  const tokenDays = Object.fromEntries([8, 6, 5, 3, 2, 1, 0].map((ago, i) => [new Date(Date.now() - ago * DAY).toISOString().slice(0, 10), [1, 2, 1, 3, 2, 1, 2][i]]));
  const tokenChats = { [new Date(Date.now() - 8 * DAY).toISOString().slice(0, 10)]: { chats: 9, loaded: 9, first: 9, saved: 6 } };
  void kv.put(`usage:v1:${tokenId}`, JSON.stringify({ last: at(HOUR), days: tokenDays, chats: tokenChats, lastLoaded: at(HOUR), counting: COUNTING }));
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    seed();
    const demoEnv: WebEnv = {
      PUBLIC_URL: url.origin,
      MEMORY_REPO: github.repo,
      MEMORY_BRANCH: "main",
      GITHUB_TOKEN: github.token,
      ALLOWED_GITHUB_USER_ID: "42",
      GITHUB_CLIENT_ID: "demo",
      GITHUB_CLIENT_SECRET: "demo",
      OAUTH_KV: kv,
      OAUTH_PROVIDER: {
        listUserGrants: async (userId: string) => ({ items: grants.filter((g) => g.userId === userId) as never[] }),
        revokeGrant: async (grantId: string) => {
          grants = grants.filter((g) => g.id !== grantId);
        },
      },
    };
    // While a wizard step is previewed, the wizard's requests (sign-in included) are answered by the preview.
    const wizard = demoWizard(request, url);
    if (wizard) return wizard;
    const version = await demoVersion(request, url, demoEnv);
    if (version) return version;
    if (url.pathname === "/login") {
      // The demo skips GitHub: one click signs in as the allowed account.
      const headers = new Headers({ Location: "/" });
      headers.append("Set-Cookie", await createSession(demoEnv, { id: "42", login: "andrea" }));
      return new Response(null, { status: 302, headers });
    }
    if (isSetupRoute(url.pathname)) return handleSetup(request, demoEnv, { fetch: github.fetch });
    if (isWebRoute(request)) return handleWeb(request, demoEnv, { fetch: github.fetch, semantic });
    if (tokenRequest(request)) {
      const answer = await handleTokenMcp(request, demoEnv, { fetch: github.fetch, semantic });
      if (answer) return answer;
    }
    if (url.pathname === "/mcp") {
      return handleMcp(
        request,
        demoEnv,
        { props: { githubId: "42", login: "andrea", label: "Demo", clientName: "demo", connectionId: "conn-g1" }, scope: ["memory:read", "memory:write"] },
        { fetch: github.fetch, semantic },
      );
    }
    return env.ASSETS ? env.ASSETS.fetch(request) : new Response("Run `vite build` first.", { status: 500 });
  },
};

// ---- setup wizard preview ------------------------------------------------------------

const WIZARD_STEPS = ["github", "owner-missing", "gone", "wrong", "failed", "signin", "repo", "all", "public", "choose", "profile", "connect"] as const;
type WizardStep = (typeof WIZARD_STEPS)[number];

/** Steps the server reports with an address instead of a status: the wizard shows them on step 1. */
const BY_ADDRESS: Partial<Record<WizardStep, string>> = {
  wrong: "/?setup=wrong_account&app=one-ai-memory-andrea&account=andrea-work&type=User",
  failed: "/?setup=failed",
};

function wizardStatus(step: WizardStep, origin: string) {
  const firstStep = ["owner-missing", "gone", "wrong", "failed"].includes(step);
  const shown = firstStep ? "github" : step === "public" || step === "choose" || step === "all" ? "repo" : step;
  const signedIn = !["github", "signin"].includes(shown);
  return {
    mode: "wizard",
    step: shown,
    signedIn,
    ownerLogin: step === "owner-missing" ? null : "andrea",
    ownerMissing: step === "owner-missing",
    lang: signedIn ? "en" : null,
    mcpUrl: `${origin}/mcp`,
    newRepoUrl: "https://github.com/new?name=ai-memory&visibility=private&owner=%40me",
    installUrl: signedIn ? "https://github.com/apps/one-ai-memory-andrea/installations/new" : null,
    installationUrl: signedIn && step !== "repo" ? "https://github.com/settings/installations/7" : null,
    app: signedIn ? { name: "one-ai-memory-andrea", htmlUrl: "https://github.com/apps/one-ai-memory-andrea" } : null,
    repo: step === "profile" || step === "connect" ? "andrea/ai-memory" : null,
    repoCandidates: step === "choose" ? ["andrea/ai-memory", "andrea/notes"] : [],
    publicRepos: step === "public" ? ["andrea/ai-memory"] : [],
    error: step === "public" ? "repo_public" : step === "all" ? "all_repos" : step === "gone" ? "app_gone" : null,
  };
}

/** Answers the wizard's requests while a preview step is chosen (cookie demo-setup). */
function demoWizard(request: Request, url: URL): Response | null {
  const redirect = (cookie: string, location = "/") =>
    new Response(null, { status: 302, headers: { Location: location, "Set-Cookie": `${cookie}; Path=/; SameSite=Lax` } });
  const chosen = /^\/api\/demo\/setup\/([\w-]+)$/.exec(url.pathname)?.[1] as WizardStep | undefined;
  if (chosen && WIZARD_STEPS.includes(chosen)) return redirect(`demo-setup=${chosen}`, BY_ADDRESS[chosen]);
  if (url.pathname === "/api/demo/app") return redirect("demo-setup=; Max-Age=0");
  const step = /(?:^|;\s*)demo-setup=([\w-]+)/.exec(request.headers.get("Cookie") ?? "")?.[1] as WizardStep | undefined;
  if (!step || !WIZARD_STEPS.includes(step)) return null;
  const next = (to: string) => Response.json({ ok: true }, { headers: { "Set-Cookie": `demo-setup=${to}; Path=/; SameSite=Lax` } });
  switch (`${request.method} ${url.pathname}`) {
    case "GET /api/setup":
      return Response.json(wizardStatus(step, url.origin));
    case "POST /api/setup/github":
      return Response.json({ action: "https://github.com/settings/apps/new?state=demo", manifest: "{}" });
    case "POST /api/setup/recheck":
    case "POST /api/setup/repo":
      return next("profile");
    case "POST /api/setup/profile":
      return next("connect");
    case "POST /api/setup/finish":
      return new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json", "Set-Cookie": "demo-setup=; Path=/; Max-Age=0; SameSite=Lax" },
      });
    case "GET /login":
      return redirect("demo-setup=repo");
  }
  return null;
}

// ---- versions and updates preview ----------------------------------------------------------

const [MAJOR, MINOR] = parseVersion(VERSION)!;
/** Two releases newer than the running one, so Settings has something to show. */
const NEXT = `${MAJOR}.${MINOR + 1}.0`;
const PATCH = `${MAJOR}.${MINOR + 1}.1`;
/** The owner's copy of the project, in the previews where the GitHub App sees it. */
const COPY = "andrea/one-ai-memory";

const demoRelease = (version: string, msAgo: number, en: string[], it: string[]) => ({
  version,
  date: at(msAgo).slice(0, 10),
  url: `https://github.com/AndrianLeah/one-ai-memory/releases/tag/v${version}`,
  bundle: `https://github.com/AndrianLeah/one-ai-memory/releases/download/v${version}/one-ai-memory-${version}.tar.gz`,
  sha256: "0".repeat(64),
  security: false,
  manual: null,
  notes: { en, it },
});

/** The project's version.json, on the demo's GitHub Pages (written on the first request: the clock is frozen before). */
function announce(): void {
  github.web.set(VERSION_URL, {
    body: JSON.stringify({
      schema: 1,
      latest: PATCH,
      releases: [
        demoRelease(
          PATCH,
          2 * DAY,
          ["History shows renamed notes under their new name.", "Fixes the search box losing focus on phones."],
          ["La cronologia mostra le note rinominate con il nuovo nome.", "Corregge la ricerca che perdeva il fuoco sui telefoni."],
        ),
        demoRelease(
          NEXT,
          9 * DAY,
          ["Settings show the running version, and update it with one click.", "Faster search in long notes."],
          ["Le impostazioni mostrano la versione in uso e la aggiornano con un clic.", "Ricerca più veloce nelle note lunghe."],
        ),
      ],
    }),
  });
}

/**
 * What Settings can show about versions (cookie demo-version):
 * - current: up to date;
 * - available: two newer releases, one click away ("Update" pretends to push, Cloudflare "deploys" it 20 seconds later);
 * - security: the newest one is a security fix (the banner on the other pages, the warning dot);
 * - manual: one of them needs steps by hand (no one-click update);
 * - updating: an update was pushed a minute ago and Cloudflare is publishing it;
 * - slow: the same, 11 minutes later (the note about Cloudflare's Builds);
 * - enable: the GitHub App doesn't see the copy of the project yet ("Done, check" links it);
 * - terminal: the demo's own answer, a manual setup (npm run update);
 * - failed: version.json could not be read.
 */
const VERSION_STATES = ["current", "available", "security", "manual", "updating", "slow", "enable", "terminal", "failed"] as const;
type VersionPreview = (typeof VERSION_STATES)[number];
/** How long the demo's Cloudflare takes to "deploy" an update. */
const DEPLOY_MS = 20_000;
const DEMO_COMMIT = "4f6c2a9e1b7d3c8f0a5e6b2d9c1f7a3e8b4d0c6a";
/** The update "pushed" from the demo's Settings. */
let pushed: { target: string; commit: string; since: number } | null = null;

const randomSha = () => Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, "0")).join("");
const demoCookie = (value: string) => `demo-version=${value}; Path=/; SameSite=Lax${value ? "" : "; Max-Age=0"}`;

/**
 * Answers the version requests of the chosen preview: the real answer (the demo's own
 * mode, a manual setup) with what the preview changes. "terminal" is the real answer as it is.
 */
async function demoVersion(request: Request, url: URL, env: WebEnv): Promise<Response | null> {
  const chosen = /^\/api\/demo\/version\/([\w-]+)$/.exec(url.pathname)?.[1] as VersionPreview | undefined;
  if (chosen && VERSION_STATES.includes(chosen)) {
    pushed = null;
    return new Response(null, { status: 302, headers: { Location: "/settings", "Set-Cookie": demoCookie(chosen === "terminal" ? "" : chosen) } });
  }
  const state = /(?:^|;\s*)demo-version=([\w-]+)/.exec(request.headers.get("Cookie") ?? "")?.[1] as VersionPreview | undefined;
  if (!state || state === "terminal" || !VERSION_STATES.includes(state)) return null;
  const lang = pickLang(request);
  const route = `${request.method} ${url.pathname}`;

  if (state === "enable") {
    // GitHub sends the owner back here after they add the copy to the app's installation.
    if (route === "GET /setup/installed") {
      return new Response(null, { status: 302, headers: { Location: "/?installation_id=7&setup_action=update" } });
    }
    // The server finds the copy: one-click updates are on from now on.
    if (route === "POST /api/setup/recheck") {
      return Response.json({ mode: "wizard", step: "done", codeRepo: COPY }, { headers: { "Set-Cookie": demoCookie("available") } });
    }
  }

  if (route === "POST /api/update") {
    const version = String(((await request.json().catch(() => ({}))) as { version?: unknown }).version ?? "");
    const error = (status: number, key: MessageKey, extra: Record<string, string> = {}) =>
      json({ error: t(lang, key, extra), code: key, ...extra }, status);
    if (state === "enable") return error(409, "updateNotLinked");
    if (state === "manual") return error(409, "updateManual", { version: NEXT });
    if (state === "failed") return error(503, "updateCheckFailed");
    // Already on its way, or nothing newer: the copy has nothing to change.
    if (state === "current" || state === "updating" || state === "slow") return json({ ok: true, upToDate: true });
    if (version !== NEXT && version !== PATCH) return error(404, "updateUnknown", { version });
    pushed = { target: version, commit: randomSha(), since: Date.now() };
    return json({ ok: true, target: version, commit: pushed.commit, changed: 12, removed: 1 });
  }
  if (route !== "GET /api/version" && route !== "POST /api/version/check") return null;

  const real = await handleWeb(request, env, { fetch: github.fetch });
  if (!real.ok) return real;
  const status = (await real.json()) as VersionStatus;
  const worker = status.updates.worker;
  status.updates =
    state === "enable"
      ? { mode: "enable", repo: null, enableUrl: "https://github.com/settings/installations/7", worker }
      : { mode: "app", repo: COPY, enableUrl: null, worker };
  if (state === "security") status.releases = status.releases.map((r) => (r.version === PATCH ? { ...r, security: true } : r));
  if (state === "manual") {
    // A manual release turns one-click updates off until the owner is past it: its text gives everyone a full way through.
    const steps =
      lang === "it"
        ? "Questa versione cambia il nome di due segreti, quindi si installa a mano una volta: segui «Update by hand» nel README del progetto (vale per le copie fatte con il pulsante Deploy e per chi ha installato dal terminale), poi rinomina i segreti come spiega la pagina della versione. Dopo, gli aggiornamenti con un clic tornano a funzionare."
        : "This version renames two secrets, so it is installed by hand once: follow “Update by hand” in the project's README (it covers copies made with the Deploy button and terminal installs), then rename the secrets as the release page explains. One-click updates work again after it.";
    status.releases = status.releases.map((r) => (r.version === NEXT ? { ...r, manual: steps } : r));
  }
  if (state === "current") {
    status.latest = status.current;
    status.releases = [];
  }
  if (state === "failed") {
    // Nothing read yet, and the list can't be read now.
    status.latest = null;
    status.releases = [];
    status.checkFailed = true;
  }
  if (state === "updating" || state === "slow") {
    const since = Date.now() - (state === "slow" ? 11 * 60_000 : 70_000);
    status.pending = { target: PATCH, commit: DEMO_COMMIT, since: new Date(since).toISOString() };
  } else if (pushed && Date.now() - pushed.since < DEPLOY_MS) {
    status.pending = { target: pushed.target, commit: pushed.commit, since: new Date(pushed.since).toISOString() };
  } else if (pushed) {
    // "Deployed": the Worker now runs the new version.
    status.current = pushed.target;
    status.pending = null;
  }
  status.releases = status.releases.filter((r) => compareVersions(r.version, status.current) > 0);
  status.behind = status.releases.length > 0;
  status.security = status.releases.some((r) => r.security);
  return json(status);
}

