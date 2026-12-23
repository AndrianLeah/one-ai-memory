#!/usr/bin/env node
/**
 * The One AI Memory plugin's hooks for Claude Code. It calls no server and no
 * model: it only adds words to the conversation at the right moments, so the
 * assistant reads the shared memory at the start, keeps its rules through a
 * compaction and remembers to save after a commit. It uses whatever connection
 * to One AI Memory Claude Code already has (a claude.ai connector or
 * `claude mcp add`).
 *
 *   node loop.mjs start       SessionStart (startup, clear): read the memory first
 *   node loop.mjs compacted   SessionStart (compact): read it again if the rules are gone
 *   node loop.mjs precompact  PreCompact: what the summary must keep
 *   node loop.mjs stop        Stop: after a commit with nothing saved since, ask once
 *
 * Any failure ends quietly: a hook must never get in the way of the session.
 */

import { mkdirSync, readdirSync, readFileSync, realpathSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, win32 } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * @typedef {{ session_id?: string, transcript_path?: string, cwd?: string, stop_hook_active?: boolean }} HookInput What Claude Code sends.
 * @typedef {{ commit: string, at: number }} ReminderState The last reminder of a session: for which commit, and when.
 */

/** At most one reminder to save in this time, however many commits follow. */
export const NUDGE_GAP_MS = 30 * 60_000;
/** Reminder state of sessions older than this is deleted. */
const STATE_DAYS = 7;

const MEMORY_TOOL = /^mcp__.+__memory_(context|search|read|history|write|edit|append|delete)$/;
const WRITE_TOOL = /^mcp__.+__memory_(write|edit|append|delete)$/;
const SHELL_TOOLS = new Set(["Bash", "PowerShell"]);
/** A word of a command line, quoted parts included. */
const WORD = `(?:[^\\s"']|"[^"]*"|'[^']*')`;
/**
 * `git commit` at the start of a command: after a line break, `;`, `&&`, `|`, `(` or `{`, a shell word like
 * `then`, or variables (`GIT_AUTHOR_DATE=… git commit`); also with git's own options before it
 * (`git -C dir commit`, `git --no-pager commit`). Not with --dry-run, which commits nothing.
 */
const GIT_COMMIT = new RegExp(
  `(?:^|[\\n;&|({])[^\\S\\n]*(?:(?:then|do|else|time|env|sudo)\\s+|\\w+=${WORD}*\\s+)*` +
    `git(?:\\.exe)?(?:\\s+(?:-[cC]\\s+${WORD}+|-[pP]|--[\\w-]+(?:=${WORD}+)?))*\\s+commit(?![\\w-])` +
    `(?!(?:"[^"]*"|'[^']*'|[^\\n;&|"'])*?\\s--dry-run(?![\\w-]))`,
);

/** @param {string} cwd */
export function startText(cwd) {
  const folder = win32.basename(cwd); // it splits on "/" too
  return [
    "One AI Memory: before your first answer, call the memory_context tool of the user's shared memory (One AI Memory) and follow the rules it returns.",
    folder ? `This session runs in the folder "${folder}": if the memory's index lists a project by that name, pass it as memory_context's project.` : "",
    "When a piece of work ends, save what is worth keeping (where the project stands, next steps, decisions, lessons) as those rules say.",
  ]
    .filter(Boolean)
    .join(" ");
}

export function compactedText() {
  return "One AI Memory: the conversation was just compacted. If the summary above doesn't hold the rules memory_context returned, call memory_context again before going on.";
}

export function precompactText() {
  return [
    "Keep in the summary, close to word for word, the rules that One AI Memory's memory_context returned: the rules for using the memory, the user's global rules and the rules of the project in use.",
    "Then list what this session decided, finished or learned that is not saved in the shared memory yet.",
  ].join(" ");
}

export const STOP_REASON =
  "One AI Memory: you made a commit and saved nothing to the shared memory since. If this work changed where a project stands, its next steps, a decision or a lesson, save it now as the memory's rules say, and tell the user in one line what you saved. If nothing is worth keeping, say so in one line.";

/**
 * What a session transcript (JSON lines) says about the memory: whether it used it,
 * and the last commit that went through and whether something was saved after it.
 * @param {string} text
 */
export function scanTranscript(text) {
  let order = 0;
  let usedMemory = false;
  /** @type {Array<{ id: string, order: number }>} */
  const writes = [];
  /** @type {Array<{ id: string, order: number }>} */
  const commits = [];
  /** @type {Set<string>} */
  const failed = new Set();
  for (const line of text.split("\n")) {
    if (!line.includes('"tool_use"') && !line.includes('"tool_result"')) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const content = entry?.message?.content;
    if (!Array.isArray(content)) continue;
    for (const block of content) {
      if (block?.type === "tool_use" && typeof block.name === "string") {
        order += 1;
        const use = { id: String(block.id ?? `use-${order}`), order };
        if (MEMORY_TOOL.test(block.name)) usedMemory = true;
        if (WRITE_TOOL.test(block.name)) writes.push(use);
        const command = block.input?.command;
        if (SHELL_TOOLS.has(block.name) && typeof command === "string" && GIT_COMMIT.test(command)) commits.push(use);
      } else if (block?.type === "tool_result" && block.is_error === true && block.tool_use_id) {
        failed.add(String(block.tool_use_id));
      }
    }
  }
  const lastCommit = commits.findLast(({ id }) => !failed.has(id)) ?? null;
  const lastWrite = writes.findLast(({ id }) => !failed.has(id)) ?? null;
  return { usedMemory, lastCommit, savedSince: lastCommit !== null && lastWrite !== null && lastWrite.order > lastCommit.order };
}

/**
 * The Stop hook's answer: a block with the reminder, or null to let Claude stop.
 * `state` is what the last reminder of this session left.
 * @param {HookInput} input
 * @param {string} transcript
 * @param {ReminderState | null} state
 */
export function stopDecision(input, transcript, state, now = Date.now()) {
  if (input.stop_hook_active) return null;
  const scan = scanTranscript(transcript);
  if (!scan.usedMemory || !scan.lastCommit || scan.savedSince) return null;
  if (state?.commit === scan.lastCommit.id) return null;
  if (state && now - state.at < NUDGE_GAP_MS) return null;
  return { decision: { decision: "block", reason: STOP_REASON }, state: { commit: scan.lastCommit.id, at: now } };
}

function stateDir() {
  return process.env.CLAUDE_PLUGIN_DATA || join(tmpdir(), "one-ai-memory-claude-code");
}

/** @param {string} sessionId */
function stateFile(sessionId) {
  return join(stateDir(), `${sessionId.replace(/[^\w.-]/g, "_")}.json`);
}

/** @param {string} sessionId @returns {ReminderState | null} */
function readState(sessionId) {
  try {
    return JSON.parse(readFileSync(stateFile(sessionId), "utf8"));
  } catch {
    return null;
  }
}

/** @param {string} sessionId @param {ReminderState} state @param {number} now */
function writeState(sessionId, state, now) {
  const dir = stateDir();
  mkdirSync(dir, { recursive: true });
  writeFileSync(stateFile(sessionId), JSON.stringify(state));
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    try {
      if (name.endsWith(".json") && now - statSync(path).mtimeMs > STATE_DAYS * 86_400_000) unlinkSync(path);
    } catch {
      // Another session may be cleaning up too.
    }
  }
}

/** @returns {HookInput} */
function readInput() {
  try {
    return JSON.parse(readFileSync(0, "utf8") || "{}");
  } catch {
    return {};
  }
}

/** @param {string | undefined} event */
function main(event) {
  const input = readInput();
  if (event === "start") return void process.stdout.write(startText(input.cwd || process.cwd()));
  if (event === "compacted") return void process.stdout.write(compactedText());
  if (event === "precompact") return void process.stdout.write(precompactText());
  if (event === "stop") {
    if (!input.transcript_path || !input.session_id) return;
    const now = Date.now();
    const answer = stopDecision(input, readFileSync(input.transcript_path, "utf8"), readState(input.session_id), now);
    if (!answer) return;
    writeState(input.session_id, answer.state, now);
    process.stdout.write(JSON.stringify(answer.decision));
  }
}

/** Whether node was started with this file: real paths, because the plugin's folder may be reached through a link. */
function isCommand() {
  try {
    return realpathSync(process.argv[1] ?? "") === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

if (isCommand()) {
  try {
    main(process.argv[2]);
  } catch {
    // Quiet on purpose: see the top of this file.
  }
}
