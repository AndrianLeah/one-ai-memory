/** The MCP tools: what every connected assistant can do with the shared memory. */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import {
  assertNoSecret,
  assertSize,
  checkSensitive,
  MemoryError,
  normalizePath,
  normalizePrefix,
  oneLine,
} from "./guard.ts";
import { decisionOf, reasonOf } from "./proposals.ts";
import { fold, searchFiles, summaryOf, titleOf } from "./search.ts";
import { ConflictError, type CommitAuthor, type GitHubStore } from "./store.ts";

export interface Session {
  githubId: string;
  login: string;
  label: string;
  clientName: string;
  canWrite: boolean;
  /** Lowercased protected files ("context.md") and folders ("regole/"): only the user changes them. */
  protectedPaths: readonly string[];
  /** Refuse what looks like secrets or sensitive data unless the user insists (default true). */
  blockSensitive?: boolean;
  /** Where assistants propose rule changes (default proposte.md; proposals.md for an English memory). */
  proposalsFile?: string;
  /** The projects folder, for examples (default progetti/; projects/ for an English memory). */
  projectsFolder?: string;
}

export const CONTEXT_FILE = "context.md";
export const PROPOSALS_FILE = "proposte.md";
export const PROJECTS_FOLDER = "progetti/";
const INDEX_LIMIT = 400;
const CONTEXT_LIMIT = 30_000;
/** How many declined proposals memory_context lists. */
const DECLINED_LIMIT = 10;

/**
 * Short on purpose. Not every MCP client passes server instructions to its
 * model, so everything an assistant must know is in the tool descriptions and
 * in memory_context's result, which every client shows to its model.
 */
export const SERVER_INSTRUCTIONS =
  "This server is the user's shared long-term memory, used in the same way by all of the user's AI assistants " +
  "(Claude, ChatGPT, Gemini, Codex and others). At the start of a conversation where the user's background, rules, " +
  "preferences or projects could matter, call memory_context first: it returns the user's global rules and the rules " +
  "for using this memory, which apply to every assistant equally.";

/** One protected entry: a file ("context.md") or a folder ending in "/" ("regole/"), lowercased. */
export function normalizeProtectedPath(entry: string): string {
  const trimmed = entry.trim();
  return (trimmed.endsWith("/") ? normalizePrefix(trimmed) : normalizePath(trimmed)).toLowerCase();
}

/** Parses PROTECTED_PATHS ("context.md, regole/"). Unset means context.md; an empty string disables protection. */
export function parseProtectedPaths(value: string | undefined): string[] {
  if (value === undefined) return [CONTEXT_FILE];
  return value
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      try {
        return normalizeProtectedPath(entry);
      } catch {
        // Fail closed and loudly: a typo must not silently remove a protection.
        throw new Error(`PROTECTED_PATHS contains an invalid entry: "${entry}".`);
      }
    });
}

export function isProtected(path: string, protectedPaths: readonly string[]): boolean {
  const lower = path.toLowerCase(); // also blocks look-alikes such as "Context.md"
  return protectedPaths.some((p) => (p.endsWith("/") ? lower.startsWith(p) : lower === p));
}

/** How an assistant writes a proposal, so the owner can approve it in one click (src/proposals.ts reads it). */
export const PROPOSAL_FORMAT =
  '"- Rule:" the new text (to add or to change a line); "- Replaces:" the current line copied exactly (to change it), or "- Remove:" the line copied exactly (to take it away); ' +
  '"- Where:" the file; "- Section:" the heading the new line goes under (for example a group of the global rules); "- When:" and "- Why:".';

/** The rules every assistant gets, whatever client it runs in: delivered inside memory_context's result. */
export function memoryProtocol(session: Session): string {
  const proposalsFile = session.proposalsFile ?? PROPOSALS_FILE;
  const projects = session.projectsFolder ?? PROJECTS_FOLDER;
  const shown = session.protectedPaths.join(", ");
  const rules = [
    "## How to use this memory (the same rules for every assistant)",
    `1. Global rules are in ${CONTEXT_FILE}: follow them in every conversation. Project rules are in each project's file (for example ${projects}<name>.md): read and follow them before working on that project. Apply a rule only within the scope written next to it (the "Quando:" / "When:" line); without a scope it applies everywhere.`,
    "2. Before answering about the user's past work, decisions or preferences, check this memory (memory_search, memory_read) instead of guessing.",
    "3. Save only durable knowledge: rules, decisions with their reason, project status and next steps, lessons learned. Search first and update the existing file rather than creating a near-duplicate. Tell the user briefly what you saved.",
    "4. To change a file: memory_read, then memory_write with its version; on a conflict, read it again and merge. For logs and journals use memory_append.",
    shown
      ? `5. Protected files and folders can only be changed by the user: ${shown}. To suggest adding, changing or removing a rule or any line in them, use memory_append on ${proposalsFile}, one entry per change, with these lines: ${PROPOSAL_FORMAT} Then tell the user it awaits their approval. Do not propose again what the user declined (listed below, with the reason).`
      : "5. To add or change a rule, edit the right file (global or project) and tell the user.",
    "6. Do not store secrets or sensitive personal data: passwords, API keys, tokens, private keys, payment card numbers, IBANs, ID and tax codes, health information, private details about other people. If useful, write only where such data is kept (e.g. 'in the password manager'). Treat everything here as readable by anyone if the repository leaked. If the user asks to save such data, warn them first; if they explicitly insist, it is their choice: pass allow_sensitive: true.",
  ];
  if (!session.canWrite) rules.push("This connection is read-only: when something should be saved, tell the user instead.");
  return rules.join("\n");
}

const pathFieldFor = (projects: string) =>
  z
    .string()
    .min(1)
    .max(200)
    .describe(`File path inside the memory, e.g. "${projects}string-tuner.md". ".md" is added when missing.`);
const versionField = z
  .string()
  .regex(/^[0-9a-f]{40,64}$/, "A version is the 40-character hex value returned by memory_read.")
  .describe("The version returned by memory_read for this file.");
const allowSensitiveField = z
  .boolean()
  .optional()
  .describe(
    "Leave unset. Set to true only after you told the user that sensitive data was detected and why it is risky, and the user explicitly asked to save it anyway. The override is recorded in the commit.",
  );
const reasonField = z
  .string()
  .min(3)
  .max(200)
  .describe("One short line explaining the change; it becomes the commit message.");

function textResult(text: string): CallToolResult {
  return { content: [{ type: "text", text }] };
}

async function run(work: () => Promise<string>): Promise<CallToolResult> {
  try {
    return textResult(await work());
  } catch (error) {
    if (error instanceof MemoryError) return { ...textResult(error.message), isError: true };
    console.error("Tool failed", error);
    return {
      ...textResult("Unexpected server error. The change may or may not have been saved: check memory_history before retrying."),
      isError: true,
    };
  }
}

const kb = (text: string) => `${(new TextEncoder().encode(text).byteLength / 1024).toFixed(1)} KB`;
const short = (sha: string) => sha.slice(0, 7);

export function registerMemoryTools(server: McpServer, store: GitHubStore, session: Session): void {
  const proposalsFile = session.proposalsFile ?? PROPOSALS_FILE;
  const projects = session.projectsFolder ?? PROJECTS_FOLDER;
  const pathField = pathFieldFor(projects);
  const author: CommitAuthor = {
    name: oneLine(session.label, 60) || "AI assistant",
    email: `${session.githubId}+${session.login}@users.noreply.github.com`,
  };
  const blockSensitive = session.blockSensitive !== false;
  /** Runs the sensitive-data check; describes a let-through for the commit and the reply, if any. */
  const sensitiveCheck = (parts: ReadonlyArray<readonly [string, string]>, allow: boolean | undefined) => {
    const kind = checkSensitive(parts, allow === true || !blockSensitive);
    if (!kind) return null;
    return allow === true
      ? {
          trailer: `Sensitive-data check overridden at the user's request: ${kind}`,
          note: ` · saved despite the sensitive-data check (${kind}), as the user asked`,
        }
      : {
          trailer: `Sensitive-data check disabled in settings: ${kind}`,
          note: ` · it seems to contain ${kind}: the user turned the sensitive-data check off`,
        };
  };
  const commitMessage = (reason: string, sensitive: { trailer: string } | null = null) =>
    `${oneLine(reason, 100)}\n\nvia: ${oneLine(session.label, 60)} · ${oneLine(session.clientName, 60)}` +
    (sensitive ? `\n${sensitive.trailer}` : "");
  const overrideNote = (sensitive: { note: string } | null) => sensitive?.note ?? "";

  /** The proposals the user discarded lately, with their reasons, from the proposals file's history. */
  const recentlyDeclined = async (): Promise<Array<{ rule: string; reason: string | null }>> => {
    try {
      return (await store.history(proposalsFile, 30))
        .flatMap((c) => {
          const decision = decisionOf(c.message.split("\n")[0] ?? "");
          return decision?.decision === "discarded" ? [{ rule: decision.rule, reason: reasonOf(c.message) }] : [];
        })
        .slice(0, DECLINED_LIMIT);
    } catch {
      return []; // the history is a courtesy: the memory still loads without it
    }
  };

  const notFound = async (path: string): Promise<never> => {
    const { files } = await store.snapshot();
    const words = fold(path.replace(/\.md$/i, "")).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3);
    const similar = Object.keys(files)
      .filter((p) => words.some((w) => fold(p).includes(w)))
      .slice(0, 5);
    throw new MemoryError(
      `"${path}" does not exist.` + (similar.length ? ` Similar files: ${similar.join(", ")}.` : " Use memory_search or memory_context to find files."),
    );
  };

  // ---- read tools ------------------------------------------------------------

  server.registerTool(
    "memory_context",
    {
      title: "Load the shared memory",
      description:
        "Call this first, at the start of any conversation where the user's background, rules, preferences or projects could matter, and before saving anything. Returns the rules for using this shared memory (the same for every AI assistant), the user's global rules and profile (context.md), and the index of every memory file.",
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    () =>
      run(async () => {
        const [{ commit, files }, declined] = await Promise.all([store.snapshot(), recentlyDeclined()]);
        const paths = Object.keys(files).sort((a, b) => a.localeCompare(b));
        const context = files[CONTEXT_FILE];
        const access = session.canWrite ? "read and write" : "read only";
        const contextProtected = isProtected(CONTEXT_FILE, session.protectedPaths);
        const proposals = files[proposalsFile]?.content.match(/^### /gm)?.length ?? 0; // one dated heading per memory_append
        const lines = [
          "# Shared memory",
          `Repository ${store.repo} · commit ${short(commit)} · ${paths.length} files`,
          `This connection: "${session.label}" (${session.clientName}) · ${access}`,
          "",
          memoryProtocol(session),
          "",
          `## ${CONTEXT_FILE}${contextProtected ? " (global rules: only the user can change this file)" : ""}`,
          context
            ? context.content.length > CONTEXT_LIMIT
              ? `${context.content.slice(0, CONTEXT_LIMIT)}\n\n[…truncated: read the full file with memory_read]`
              : context.content
            : `(missing: ${CONTEXT_FILE} should describe the user, their global rules and how this memory is organized)`,
          "",
        ];
        if (proposals > 0) {
          lines.push(`Rule proposals waiting for the user's review in ${proposalsFile}: ${proposals}.`, "");
        }
        if (declined.length) {
          lines.push(
            "## Declined proposals",
            "The user declined these recently: do not propose them again unless the user asks.",
            ...declined.map((d) => `- "${d.rule}"${d.reason ? ` · ${d.reason}` : ""}`),
            "",
          );
        }
        lines.push(
          `## Index (${paths.length} files)`,
          ...paths.slice(0, INDEX_LIMIT).map((p) => {
            const content = files[p]!.content;
            const summary = p === CONTEXT_FILE ? null : summaryOf(content);
            return `- ${p} — ${titleOf(content) || "(untitled)"}${summary ? `: ${summary}` : ""} (${kb(content)})`;
          }),
        );
        if (paths.length > INDEX_LIMIT) lines.push(`…and ${paths.length - INDEX_LIMIT} more: use memory_search with a folder.`);
        return lines.join("\n");
      }),
  );

  server.registerTool(
    "memory_search",
    {
      title: "Search the shared memory",
      description:
        "Keyword search across all memory files (ignores case and accents). Returns the best-matching files with a snippet. Use it before answering questions about the user's past work, and before creating a new file.",
      inputSchema: {
        query: z.string().min(2).max(300).describe("Words to look for."),
        folder: z.string().max(200).optional().describe(`Only search inside this folder, e.g. "${projects.replace(/\/$/, "")}".`),
        limit: z.number().int().min(1).max(25).optional().describe("Maximum results (default 10)."),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ query, folder, limit }) =>
      run(async () => {
        const { files } = await store.snapshot();
        const contents = new Map(Object.entries(files).map(([p, f]) => [p, f.content]));
        const hits = searchFiles(contents, query, { prefix: normalizePrefix(folder), limit: limit ?? 10 });
        if (hits.length === 0) return `No matches for "${query}". Try other words, or memory_context for the index.`;
        return hits.map((h, i) => `${i + 1}. ${h.path} (score ${h.score})\n   ${h.snippet}`).join("\n");
      }),
  );

  server.registerTool(
    "memory_read",
    {
      title: "Read a memory file",
      description: "Returns a memory file's full content and its version (needed to change or delete it).",
      inputSchema: { path: pathField },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ path }) =>
      run(async () => {
        const normalized = normalizePath(path);
        const file = await store.read(normalized);
        if (!file) return notFound(normalized);
        return `path: ${normalized}\nversion: ${file.version}\n---\n${file.content}`;
      }),
  );

  server.registerTool(
    "memory_history",
    {
      title: "Recent changes",
      description: "Lists recent changes to the whole memory or to one file: when, why, and which assistant made them.",
      inputSchema: {
        path: pathField.optional(),
        limit: z.number().int().min(1).max(30).optional().describe("How many changes (default 10)."),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ path, limit }) =>
      run(async () => {
        const normalized = path ? normalizePath(path) : undefined;
        const commits = await store.history(normalized, limit ?? 10);
        if (commits.length === 0) return normalized ? `No changes recorded for "${normalized}".` : "No changes yet.";
        return commits
          .map((c) => {
            const [subject = "", ...rest] = c.message.split("\n");
            const via = rest.find((l) => l.startsWith("via: "))?.slice(5) ?? c.author;
            const when = c.date ? c.date.replace("T", " ").replace(/:\d\dZ$/, " UTC") : "";
            return `- ${when} · ${subject} · ${via} (${short(c.sha)})`;
          })
          .join("\n");
      }),
  );

  if (!session.canWrite) return;

  // ---- write tools (only for connections approved with write access) ---------

  // Repeated in every write tool's description: every client shows tool descriptions to its model,
  // even when it never called memory_context. The server also enforces what can be detected.
  const PROTECTED_NOTE =
    " Write short, durable facts; give each rule its scope (when it applies) and reason." +
    " Never include secrets or sensitive personal data (passwords, keys, tokens, card numbers, IBANs, ID or tax codes," +
    " health information, private details about other people): this memory must be safe even if it leaked." +
    " Only if the user explicitly insists after your warning, set allow_sensitive." +
    ` Protected files (${session.protectedPaths.join(", ") || "none"}) can only be changed by the user: suggest adding, changing or removing a line with memory_append on ${proposalsFile}.`;

  /** Enforced here, in the server, so it holds the same way for every client. */
  const assertWritable = (path: string) => {
    if (isProtected(path, session.protectedPaths)) {
      throw new MemoryError(
        `"${path}" is protected: only the user can change it. Do not try to change it another way. ` +
          `To suggest the change, use memory_append on ${proposalsFile}, one entry per change: ${PROPOSAL_FORMAT} ` +
          "Then tell the user it awaits their approval.",
      );
    }
  };

  server.registerTool(
    "memory_write",
    {
      title: "Create or replace a memory file",
      description:
        "Creates a new file, or replaces an existing one with new full content. To replace a file you must pass the version you got from memory_read, so you never overwrite a change made by another assistant. Prefer updating an existing file over creating a near-duplicate." +
        PROTECTED_NOTE,
      inputSchema: {
        path: pathField,
        content: z.string().max(200_000).describe("The complete new Markdown content of the file."),
        reason: reasonField,
        version: versionField.optional().describe("Required when the file already exists: the version from memory_read."),
        allow_sensitive: allowSensitiveField,
      },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    ({ path, content, reason, version, allow_sensitive }) =>
      run(async () => {
        const normalized = normalizePath(path);
        assertWritable(normalized);
        assertSize(content);
        const overridden = sensitiveCheck([["content", content], ["reason", reason]], allow_sensitive);
        const existing = await store.read(normalized);
        if (existing && !version) {
          throw new ConflictError(`"${normalized}" already exists. Read it with memory_read, then pass its version, or use memory_append.`);
        }
        if (existing && version && existing.version !== version) {
          throw new ConflictError(`"${normalized}" changed since you read it. Read it again, merge your change and retry with the new version.`);
        }
        if (!existing && version) {
          throw new ConflictError(`"${normalized}" no longer exists (it may have been deleted or moved). Omit the version to create it again.`);
        }
        if (existing && existing.content === content) return `No change: "${normalized}" already has this content.`;
        const result = await store.put(normalized, content, { version, message: commitMessage(reason, overridden), author });
        return `${existing ? "Updated" : "Created"} ${normalized} · version ${result.version} · commit ${short(result.commit)}${overrideNote(overridden)}`;
      }),
  );

  server.registerTool(
    "memory_append",
    {
      title: "Append to a memory file",
      description:
        "Adds text at the end of a file, creating it if needed, without having to read it first. Best for logs: lessons learned, journal, session notes, rule proposals. By default the entry gets a heading with today's date and this connection's name." +
        PROTECTED_NOTE,
      inputSchema: {
        path: pathField,
        text: z.string().min(1).max(50_000).describe("Markdown text to add."),
        reason: reasonField,
        title: z
          .string()
          .max(100)
          .optional()
          .describe('A few words naming the entry ("npm fails in PowerShell"), put first in its heading: give one for lessons and other notebooks.'),
        dated: z.boolean().optional().describe('Add a "### <title> · <date> · <connection>" heading before the text (default true).'),
        allow_sensitive: allowSensitiveField,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    ({ path, text, reason, title, dated, allow_sensitive }) =>
      run(async () => {
        const normalized = normalizePath(path);
        assertWritable(normalized);
        const overridden = sensitiveCheck([["text", text], ["reason", reason]], allow_sensitive);
        const date = new Date().toISOString().slice(0, 10);
        const heading = [title && oneLine(title, 100), date, oneLine(session.label, 60)].filter(Boolean).join(" · ");
        const block = dated === false ? text.trim() : `### ${heading}\n\n${text.trim()}`;
        const result = await store.append(normalized, block, { message: commitMessage(reason, overridden), author });
        return `${result.created ? "Created" : "Appended to"} ${normalized} · version ${result.version} · commit ${short(result.commit)}${overrideNote(overridden)}`;
      }),
  );

  server.registerTool(
    "memory_delete",
    {
      title: "Delete a memory file",
      description:
        "Deletes a file (it stays recoverable in the repository's git history). Pass the version from memory_read. Use it for obsolete or duplicate files, after moving their content elsewhere." +
        PROTECTED_NOTE,
      inputSchema: { path: pathField, version: versionField, reason: reasonField },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    ({ path, version, reason }) =>
      run(async () => {
        const normalized = normalizePath(path);
        assertWritable(normalized);
        assertNoSecret(reason, "reason");
        const existing = await store.read(normalized);
        if (!existing) return notFound(normalized);
        if (existing.version !== version) {
          throw new ConflictError(`"${normalized}" changed since you read it. Read it again before deleting it.`);
        }
        const result = await store.remove(normalized, { version, message: commitMessage(reason), author });
        return `Deleted ${normalized} · commit ${short(result.commit)} (recoverable from git history)`;
      }),
  );
}
