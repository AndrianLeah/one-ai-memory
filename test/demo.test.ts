/**
 * The local demo (npm run demo, test/smoke/demo.ts) shows the English memory
 * of the README's screenshots: notes, proposals, history, connections and the
 * setup wizard's preview.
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
    assert.deepEqual([memory.proposalsFile, memory.proposals], ["proposals.md", 2]);

    const proposals = await get("/api/proposals", cookie);
    assert.deepEqual(
      proposals.pending.map((p: { author: string; section: string; line: string }) => [p.author, p.section, p.line]),
      [
        ["ChatGPT", "Global rules", "When you write code for my projects, use TypeScript instead of JavaScript. When: every time you write code. Why: the active projects are in TypeScript."],
        ["Claude work", "Global rules", "Answer concisely: the answer first, then the details only if needed. When: always."],
      ],
    );
    assert.equal(proposals.globalRules.length, 3);
    assert.deepEqual(
      proposals.decided.map((d: { decision: string; rule: string; label: string }) => [d.decision, d.rule, d.label]),
      [
        ["discarded", "Indent code with tabs", "Andrea"],
        ["approved", "Before proposing code, read the project's rules.", "Andrea"],
      ],
    );

    const { commits } = await get("/api/history?limit=100", cookie);
    assert.equal(commits.length, 17);
    assert.deepEqual(
      [...new Set(commits.map((c: { label: string; client: string }) => `${c.label} · ${c.client}`))].sort(),
      ["Andrea · ", "ChatGPT · ChatGPT", "Claude Code · claude-code", "Claude personal · Claude", "Claude work · Claude"],
    );
    assert.equal(commits[0].subject, "Update the status after the tests");

    const { connections } = await get("/api/connections", cookie);
    assert.deepEqual(
      connections.map((c: { label: string }) => c.label).sort(),
      ["ChatGPT", "Claude Code", "Claude personal", "Claude work", "Gemini CLI"],
    );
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
});
