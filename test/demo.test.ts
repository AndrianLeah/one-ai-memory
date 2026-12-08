/**
 * The local demo (npm run demo, test/smoke/demo.ts) shows the English memory
 * of the README's screenshots: notes, proposals, history, connections, the
 * setup wizard's preview and the previews of new versions and updates.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Env } from "../src/env.ts";
import demo from "./smoke/demo.ts";

const BASE = "http://localhost:8790";
const noAssets = {} as Env;

async function get(path: string, cookie: string): Promise<Record<string, any>> {
  const response = await demo.fetch(new Request(`${BASE}${path}`, { headers: { Cookie: cookie } }), noAssets);
  assert.equal(response.status, 200, path);
  return (await response.json()) as Record<string, any>;
}

describe("local demo", () => {
  it("shows an English memory, with English history and proposals", async () => {
    const login = await demo.fetch(new Request(`${BASE}/login`), noAssets);
    const cookie = login.headers.get("Set-Cookie")!.split(";")[0]!;

    assert.equal((await get("/api/session", cookie)).memoryLang, "en");
    const memory = await get("/api/memory", cookie);
    assert.deepEqual(memory.files.map((f: { path: string }) => f.path), [
      "context.md",
      "journal/2026-12.md",
      "lessons.md",
      "projects/_template.md",
      "projects/one-ai-memory.md",
      "projects/plant-care.md",
      "projects/string-tuner.md",
      "proposals.md",
    ]);
    assert.deepEqual([memory.proposalsFile, memory.proposals], ["proposals.md", 4]);

    const proposals = await get("/api/proposals", cookie);
    assert.deepEqual(
      proposals.pending.map((p: { author: string; kind: string; line: string }) => [p.author, p.kind, p.line]),
      [
        ["Claude Code", "change", "Answer in English; write code, comments and commits in English too. Why: the repositories are in English."],
        ["Claude personal", "remove", "Do not store sensitive data in the memory. Why: the server already blocks it."],
        ["ChatGPT", "add", "When you write code for my projects, use TypeScript instead of JavaScript. When: every time you write code. Why: the active projects are in TypeScript."],
        ["Claude work", "add", "Answer concisely: the answer first, then the details only if needed. When: always."],
      ],
    );
    assert.equal(proposals.globalGroups.flatMap((g: { items: unknown[] }) => g.items).length, 3);
    assert.deepEqual(
      proposals.decided.map((d: { decision: string; rule: string; label: string }) => [d.decision, d.rule, d.label]),
      [
        ["discarded", "Indent code with tabs", "Andrea"],
        ["approved", "Before proposing code, read the project's rules.", "Andrea"],
      ],
    );

    const { commits } = await get("/api/history?limit=100", cookie);
    assert.equal(commits.length, 18);
    assert.deepEqual(
      [...new Set(commits.map((c: { label: string; client: string }) => `${c.label} · ${c.client}`))].sort(),
      ["Andrea · ", "ChatGPT · ChatGPT", "Claude Code · claude-code", "Claude personal · Claude", "Claude work · Claude"],
    );
    assert.equal(commits[0].subject, "Update the status after the tests");

    const { connections } = await get("/api/connections", cookie);
    assert.deepEqual(
      connections.map((c: { label: string }) => c.label).sort(),
      ["ChatGPT", "Claude Code", "Claude personal", "Claude work", "Codex cloud", "Gemini CLI"],
    );
    assert.equal(connections.find((c: { label: string }) => c.label === "Codex cloud").kind, "token");

    // A token created in the demo works on its /mcp, as a cloud agent's curl would call it.
    const created = await demo.fetch(
      new Request(`${BASE}/api/connections/tokens`, {
        method: "POST",
        headers: { Cookie: cookie, "Content-Type": "application/json", "Sec-Fetch-Site": "same-origin" },
        body: JSON.stringify({ label: "Antigravity" }),
      }),
      noAssets,
    );
    const { token } = (await created.json()) as { token: string };
    const call = await demo.fetch(
      new Request(`${BASE}/mcp`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "memory_context", arguments: {} } }),
      }),
      noAssets,
    );
    assert.match(JSON.stringify(await call.json()), /This connection: \\"Antigravity\\" \(Token\)/);
  });

  it("previews the setup wizard in English", async () => {
    const chosen = await demo.fetch(new Request(`${BASE}/api/demo/setup/repo`), noAssets);
    const cookie = chosen.headers.get("Set-Cookie")!.split(";")[0]!;
    const status = await get("/api/setup", cookie);
    assert.deepEqual([status.step, status.lang], ["repo", "en"]);
    assert.match(status.newRepoUrl, /[?&]name=ai-memory&/);
    const profile = await get("/api/setup", "demo-setup=profile");
    assert.equal(profile.repo, "andrea/ai-memory");
  });

  it("announces newer versions, and previews every state of Settings' Version card", async () => {
    const login = await demo.fetch(new Request(`${BASE}/login`), noAssets);
    const session = login.headers.get("Set-Cookie")!.split(";")[0]!;
    const post = (path: string, cookie: string, body?: unknown) =>
      demo.fetch(
        new Request(`${BASE}${path}`, {
          method: "POST",
          headers: { Cookie: cookie, "Content-Type": "application/json", "Sec-Fetch-Site": "same-origin" },
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
        noAssets,
      );
    const preview = async (state: string) => {
      const chosen = await demo.fetch(new Request(`${BASE}/api/demo/version/${state}`), noAssets);
      assert.deepEqual([chosen.status, chosen.headers.get("Location")], [302, "/settings"], state);
      const cookie = chosen.headers.get("Set-Cookie")!.split(";")[0]!;
      return cookie.endsWith("=") ? session : `${session}; ${cookie}`;
    };
    const summary = (v: Record<string, any>) => [v.updates.mode, v.behind, v.releases.length, v.security, v.checkFailed, v.pending?.target ?? null];

    // The demo's own answer: a manual setup, two newer releases with notes.
    const terminal = await get("/api/version", await preview("terminal"));
    assert.deepEqual(summary(terminal), ["terminal", true, 2, false, false, null]);
    assert.ok(terminal.releases.every((r: { notes: string[]; date: string }) => r.notes.length > 0 && r.date <= new Date().toISOString().slice(0, 10)));
    const [patch] = terminal.releases.map((r: { version: string }) => r.version);
    assert.equal(terminal.latest, patch);
    assert.match((await get("/api/version", `${session}; oam-lang=it`)).releases[1].notes[0], /impostazioni/);

    assert.deepEqual(summary(await get("/api/version", await preview("current"))), ["app", false, 0, false, false, null]);
    assert.deepEqual(summary(await get("/api/version", await preview("security"))), ["app", true, 2, true, false, null]);
    assert.deepEqual(summary(await get("/api/version", await preview("updating"))), ["app", true, 2, false, false, patch]);
    assert.deepEqual(summary(await get("/api/version", await preview("slow"))), ["app", true, 2, false, false, patch]);
    const failed = await get("/api/version", await preview("failed"));
    assert.deepEqual([...summary(failed), failed.latest], ["app", false, 0, false, true, null, null]);
    const manual = await get("/api/version", await preview("manual"));
    assert.deepEqual(manual.releases.map((r: { manual: string | null }) => !!r.manual), [false, true]);
    assert.equal((await post("/api/update", await preview("manual"), { version: patch })).status, 409);

    // Enable: GitHub's return after the copy was added links it, and one-click updates are on.
    const enable = await preview("enable");
    assert.deepEqual(summary(await get("/api/version", enable)), ["enable", true, 2, false, false, null]);
    const back = await demo.fetch(new Request(`${BASE}/setup/installed?installation_id=7&setup_action=update`, { headers: { Cookie: enable } }), noAssets);
    assert.equal(back.headers.get("Location"), "/?installation_id=7&setup_action=update");
    const linked = await post("/api/setup/recheck", enable, { installationId: 7 });
    assert.equal(linked.status, 200);
    const available = `${session}; ${linked.headers.get("Set-Cookie")!.split(";")[0]!}`;
    const app = await get("/api/version", available);
    assert.deepEqual(summary(app), ["app", true, 2, false, false, null]);

    // One click: pushed, then "deployed" by the demo's Cloudflare.
    const pushed = await post("/api/update", available, { version: app.latest });
    assert.equal(pushed.status, 200);
    const result = (await pushed.json()) as Record<string, any>;
    assert.deepEqual([result.ok, result.target], [true, patch]);
    assert.equal((await get("/api/version", available)).pending.commit, result.commit);
    assert.equal((await post("/api/update", available, { version: "9.9.9" })).status, 404);
  });
});
