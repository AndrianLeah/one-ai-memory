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
 */

import type { Env } from "../../src/env.ts";
import { handleMcp } from "../../src/mcp.ts";
import { handleSetup, isSetupRoute } from "../../src/setup.ts";
import { createSession, handleWeb, isWebRoute, type WebEnv } from "../../src/web.ts";
import { FakeGitHub, FakeKV } from "../helpers.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const at = (msAgo: number) => new Date(Date.now() - msAgo).toISOString().replace(/\.\d+Z$/, "Z");
const via = (subject: string, label: string, client: string) => `${subject}\n\nvia: ${label} · ${client}`;

const github = new FakeGitHub();
const kv = new FakeKV();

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

- Answer in English. Why: it is my working language.
- Do not store sensitive data in the memory.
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
  commit("proposals.md", proposals(CONCISE()), 5 * HOUR, "Proposal discarded: Indent code with tabs", "Andrea");
  commit("proposals.md", proposals(TYPESCRIPT(), CONCISE()), 3 * HOUR, via("Propose a rule about TypeScript", "ChatGPT", "ChatGPT"), "ChatGPT");
  commit("projects/string-tuner.md", TUNER, 2 * HOUR, via("Update the status after the tests", "Claude work", "Claude"), "Claude work");
  github.now = at(0);
  grants = [
    ["g1", "Claude work", "Claude", true, 2 * 60_000, [1, 0, 2, 3, 1, 2, 4, 1, 2, 5, 6, 3, 7, 8]],
    ["g2", "Claude personal", "Claude", true, DAY, [0, 1, 2, 0, 1, 2, 0, 0, 1, 2, 0, 1, 0, 0]],
    ["g3", "ChatGPT", "ChatGPT", true, 3 * HOUR, [1, 2, 3, 3, 2, 4, 3, 5, 4, 5, 6, 4, 6, 0]],
    ["g4", "Gemini CLI", "gemini-cli", false, 3 * DAY, [0, 1, 0, 2, 1, 0, 2, 1, 0, 1, 2, 0, 0, 0]],
    ["g5", "Claude Code", "claude-code", true, 5 * 60_000, [2, 3, 4, 3, 5, 6, 4, 6, 7, 5, 7, 8, 6, 0]],
  ].map(([id, label, clientName, write, lastAgo, days]) => {
    const connectionId = `conn-${id}`;
    const record: Record<string, number> = {};
    (days as number[]).forEach((count, i) => {
      if (count) record[new Date(Date.now() - (13 - i) * DAY).toISOString().slice(0, 10)] = count;
    });
    void kv.put(`usage:v1:${connectionId}`, JSON.stringify({ last: at(lastAgo as number), days: record }));
    return {
      id: id as string,
      clientId: `client-${id}`,
      userId: "42",
      scope: write ? ["memory:read", "memory:write"] : ["memory:read"],
      metadata: { label: label as string, clientName: clientName as string, connectionId },
      createdAt: Math.floor((Date.now() - 20 * DAY) / 1000),
    };
  });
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
    if (url.pathname === "/login") {
      // The demo skips GitHub: one click signs in as the allowed account.
      const headers = new Headers({ Location: "/" });
      headers.append("Set-Cookie", await createSession(demoEnv, { id: "42", login: "andrea" }));
      return new Response(null, { status: 302, headers });
    }
    if (isSetupRoute(url.pathname)) return handleSetup(request, demoEnv, { fetch: github.fetch });
    if (isWebRoute(request)) return handleWeb(request, demoEnv, { fetch: github.fetch });
    if (url.pathname === "/mcp") {
      return handleMcp(
        request,
        demoEnv,
        { props: { githubId: "42", login: "andrea", label: "Demo", clientName: "demo", connectionId: "conn-g1" }, scope: ["memory:read", "memory:write"] },
        { fetch: github.fetch },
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
