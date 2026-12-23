/**
 * The Claude Code plugin (plugins/claude-code): its manifests, and the hook
 * script that reminds Claude to read the memory and to save after a commit.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { cp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { compactedText, NUDGE_GAP_MS, precompactText, scanTranscript, startText, STOP_REASON, stopDecision } from "../plugins/claude-code/hooks/loop.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PLUGIN = join(ROOT, "plugins", "claude-code");
const SCRIPT = join(PLUGIN, "hooks", "loop.mjs");

let ids = 0;
const use = (name: string, input: Record<string, unknown> = {}) => {
  const id = `toolu_${++ids}`;
  return { id, line: JSON.stringify({ type: "assistant", message: { content: [{ type: "tool_use", id, name, input }] } }) };
};
const result = (id: string, isError = false) =>
  JSON.stringify({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: id, is_error: isError, content: "ok" }] } });
const bash = (command: string) => use("Bash", { command });
const transcript = (...lines: string[]) => lines.join("\n") + "\n";

describe("Claude Code plugin: manifests", () => {
  it("lists the plugin in the repository's marketplace, and its hooks run the script", () => {
    const market = JSON.parse(readFileSync(join(ROOT, ".claude-plugin", "marketplace.json"), "utf8"));
    assert.equal(market.name, "one-ai-memory");
    assert.deepEqual(market.plugins.map((p: { name: string; source: string }) => [p.name, p.source]), [["one-ai-memory", "./plugins/claude-code"]]);
    assert.equal(JSON.parse(readFileSync(join(PLUGIN, ".claude-plugin", "plugin.json"), "utf8")).name, "one-ai-memory");

    const hooks = JSON.parse(readFileSync(join(PLUGIN, "hooks", "hooks.json"), "utf8")).hooks;
    assert.deepEqual(Object.keys(hooks).sort(), ["PreCompact", "SessionStart", "Stop"]);
    assert.deepEqual(hooks.SessionStart.map((h: { matcher: string }) => h.matcher), ["startup|clear", "compact"]);
    const commands = Object.values(hooks).flatMap((groups) => (groups as Array<{ hooks: Array<{ command: string }> }>).flatMap((g) => g.hooks.map((h) => h.command)));
    for (const command of commands) assert.match(command, /^node "\$\{CLAUDE_PLUGIN_ROOT\}\/hooks\/loop\.mjs" (start|compacted|precompact|stop)$/);
    assert.ok(existsSync(SCRIPT));
  });
});

describe("Claude Code plugin: what it tells Claude", () => {
  it("asks to read the memory first, with the folder as the project to look for", () => {
    assert.match(startText(""), /call the memory_context tool/);
    // Whatever computer the session runs on, and whichever one runs this test.
    for (const cwd of ["F:\\Progetti\\string-tuner", "/home/me/string-tuner", "/home/me/string-tuner/"]) assert.match(startText(cwd), /folder "string-tuner"/, cwd);
    for (const cwd of ["", "/", "F:\\"]) assert.doesNotMatch(startText(cwd), /folder/, cwd);
    assert.match(compactedText(), /call memory_context again/);
    assert.match(precompactText(), /Keep in the summary/);
  });
});

describe("Claude Code plugin: the reminder after a commit", () => {
  it("finds the last commit that went through, and whether the memory was written after it", () => {
    const context = use("mcp__memory__memory_context");
    const commit = bash('git add -A && git commit -m "Fix the tuner"');
    const failedCommit = bash("git commit -m nothing");
    let scan = scanTranscript(transcript(context.line, commit.line, result(commit.id), failedCommit.line, result(failedCommit.id, true)));
    assert.deepEqual([scan.usedMemory, scan.lastCommit?.id, scan.savedSince], [true, commit.id, false]);

    const write = use("mcp__claude_ai_One_AI_Memory__memory_append", { path: "journal/2026-12.md" });
    scan = scanTranscript(transcript(context.line, commit.line, result(commit.id), write.line));
    assert.equal(scan.savedSince, true);
  });

  it("doesn't count a write the memory refused as something saved", () => {
    const context = use("mcp__memory__memory_context");
    const commit = bash("git commit -m x");
    const refused = use("mcp__memory__memory_write", { path: "context.md" });
    const text = transcript(context.line, commit.line, result(commit.id), refused.line, result(refused.id, true));
    assert.equal(scanTranscript(text).savedSince, false);
    assert.ok(stopDecision({}, text, null));

    const retried = use("mcp__memory__memory_append", { path: "proposals.md" });
    assert.equal(scanTranscript(text + transcript(retried.line, result(retried.id))).savedSince, true);
  });

  it("recognises commits with options before them, and nothing that only mentions one", () => {
    const commits = [
      "git commit -m x",
      "cd app && git commit -am x",
      'git -c user.name="Andrian Leah" -c user.email=a@b.c commit -q -F msg.txt',
      "git -C ../repo commit",
      "git --no-pager commit -m x",
      "git --git-dir=../repo/.git -P commit -m x",
      "git.exe commit -m x",
      'GIT_AUTHOR_DATE="2026-01-01 10:00" GIT_EDITOR= git commit -m x',
      "env GIT_AUTHOR_NAME=me git commit -m x",
      "time git commit -m x",
      "sudo git commit -m x",
      "git add -A && { git commit -m x; }",
      "if git diff --quiet; then echo clean; else git commit -am x; fi",
      "if true; then git commit -am x; fi",
      "for repo in a b; do git commit -am x; done",
      'git commit -m "Explain --dry-run"',
      "git commit -m x && npm run release -- 1.0.0 --dry-run",
    ];
    for (const command of commits) assert.ok(scanTranscript(transcript(bash(command).line)).lastCommit, command);
    const others = [
      "git log --grep commit",
      "echo git commit",
      "gh pr create --title commit",
      "git commit-tree abc",
      "git --no-pager log commit",
      "git commit --dry-run",
      'git commit -m "A message" --dry-run --short',
    ];
    for (const command of others) assert.equal(scanTranscript(transcript(bash(command).line)).lastCommit, null, command);
    assert.ok(scanTranscript(transcript(use("PowerShell", { command: "git commit -m x" }).line)).lastCommit);
  });

  it("asks once per commit, at most once in half an hour, never again right after asking", () => {
    const context = use("mcp__memory__memory_search");
    const commit = bash("git commit -m one");
    const text = transcript(context.line, commit.line, result(commit.id));
    const now = 1_000_000_000_000;

    const first = stopDecision({}, text, null, now);
    assert.deepEqual(first?.decision, { decision: "block", reason: STOP_REASON });
    assert.equal(stopDecision({ stop_hook_active: true }, text, null, now), null);
    assert.equal(stopDecision({}, text, first!.state, now + 2 * NUDGE_GAP_MS), null, "the same commit");

    const second = bash("git commit -m two");
    const later = text + transcript(second.line, result(second.id));
    assert.equal(stopDecision({}, later, first!.state, now + NUDGE_GAP_MS / 2), null, "too soon");
    assert.ok(stopDecision({}, later, first!.state, now + NUDGE_GAP_MS));
  });

  it("stays quiet in a session that never used the memory or made no commit", () => {
    const commit = bash("git commit -m x");
    assert.equal(stopDecision({}, transcript(commit.line, result(commit.id)), null), null);
    assert.equal(stopDecision({}, transcript(use("mcp__memory__memory_context").line), null), null);
    assert.equal(stopDecision({}, "not json\n{\n", null), null);
  });

  it("runs as Claude Code runs it: JSON in, the block out once, its state in the plugin's data folder", async () => {
    const dir = mkdtempSync(join(tmpdir(), "one-ai-memory-plugin-"));
    try {
      const commit = bash("git commit -m x");
      const path = join(dir, "session.jsonl");
      writeFileSync(path, transcript(use("mcp__memory__memory_context").line, commit.line, result(commit.id)));
      const run = (event: string, input: object) =>
        spawnSync(process.execPath, [SCRIPT, event], { input: JSON.stringify(input), encoding: "utf8", env: { ...process.env, CLAUDE_PLUGIN_DATA: join(dir, "data") } });

      const stop = { session_id: "abc-123", transcript_path: path, stop_hook_active: false };
      const first = run("stop", stop);
      assert.equal(first.status, 0);
      assert.deepEqual(JSON.parse(first.stdout), { decision: "block", reason: STOP_REASON });
      assert.ok(existsSync(join(dir, "data", "abc-123.json")));
      assert.equal(run("stop", stop).stdout, "");

      assert.match(run("start", { cwd: join(dir, "meshboard") }).stdout, /folder "meshboard"/);
      // A plugin folder reached through a link (a ~/.claude kept elsewhere).
      await cp(PLUGIN, join(dir, "plugin"), { recursive: true });
      symlinkSync(join(dir, "plugin"), join(dir, "linked"), "junction");
      const linked = spawnSync(process.execPath, [join(dir, "linked", "hooks", "loop.mjs"), "compacted"], { input: "{}", encoding: "utf8" });
      assert.deepEqual([linked.status, linked.stdout], [0, compactedText()]);

      const broken = spawnSync(process.execPath, [SCRIPT, "stop"], { input: "{", encoding: "utf8" });
      assert.deepEqual([broken.status, broken.stdout], [0, ""]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
