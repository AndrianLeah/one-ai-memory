/** The MCP tools, prompts and resources: what every connected assistant can do with the shared memory. */

import { type McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import {
  assertNoSecret,
  assertNoteLimit,
  assertSize,
  checkSensitive,
  formatKb,
  MAX_RULE_LENGTH,
  MemoryError,
  normalizePath,
  normalizePrefix,
  NOTE_LIMIT_DEFAULT,
  oneLine,
  singleLine,
} from "./guard.ts";
import { canSee } from "./access.ts";
import { byteSize } from "./bytes.ts";
import { healthOf, isArchived, isProject, type Issue } from "./health.ts";
import { type Lang, type Layout, LAYOUTS, MEMORY_LANGS } from "./layouts.ts";
import { decisionOf, formatRule, parseProposals, reasonOf } from "./proposals.ts";
import { fold, searchFiles, summaryOf, titleOf } from "./search.ts";
import { hybridSearch, type Semantic } from "./semantic.ts";
import { ConflictError, type CommitAuthor, type FileChange, type GitHubStore } from "./store.ts";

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
  /** Where assistants propose rule changes (default proposte.md; named in the memory's language, src/layouts.ts). */
  proposalsFile?: string;
  /** The projects folder (default progetti/); it also tells the memory's language, each having its own. */
  projectsFolder?: string;
  /** The lessons notebook, the journal folder and the project template, for the prompts. */
  lessonsFile?: string;
  journalFolder?: string;
  projectTemplate?: string;
  /** Set by the owner (src/access.ts): every change goes through proposals. */
  proposeOnly?: boolean;
  /** Set by the owner: the folders this connection sees ("" for notes outside folders); null or absent: every note. */
  folders?: readonly string[] | null;
  /** Search by meaning (src/semantic.ts), when the Worker has Workers AI and the owner left it on. */
  semantic?: Semantic | null;
  /** The owner's size per note in bytes (default 16 KiB), and whether past it a note only needs care or a write is refused. */
  noteSizeLimit?: number;
  noteSizeMode?: "warn" | "refuse";
}

export const CONTEXT_FILE = "context.md";
export const PROPOSALS_FILE = "proposte.md";
export const PROJECTS_FOLDER = "progetti/";
export const INDEX_LIMIT = 400;
export const CONTEXT_LIMIT = 30_000;
/** How many declined proposals memory_context lists. */
const DECLINED_LIMIT = 10;
/** How many issues memory_context's "Needs care" lists. */
const CARE_LIMIT = 10;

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
  '"- Where:" the file; "- Section:" the heading the new line goes under (for example a group of the global rules); "- When:" and "- Why:". ' +
  `A rule is one line of at most ${MAX_RULE_LENGTH} characters, When and Why included: split a longer one into several proposals.`;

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
  ];
  if (session.canWrite && session.proposeOnly) {
    rules.push(
      `4-5. This connection can only propose changes, to any note: write each one with memory_append on ${proposalsFile}, one entry per change, with these lines: ${PROPOSAL_FORMAT} The user approves or discards it; tell them it is waiting. Do not propose again what the user declined (listed below, with the reason).`,
    );
  } else {
    rules.push(
      "4. To change part of a file, use memory_edit with the passage copied exactly from memory_read; memory_write replaces a whole file and needs its version. On a conflict, read the file again and merge. For logs and journals use memory_append.",
      shown
        ? `5. Protected files and folders can only be changed by the user: ${shown}. To suggest adding, changing or removing a rule or any line in them, use memory_append on ${proposalsFile}, one entry per change, with these lines: ${PROPOSAL_FORMAT} Then tell the user it awaits their approval. Do not propose again what the user declined (listed below, with the reason).`
        : `5. To add or change a rule, edit the right file (global or project) and tell the user. A rule is one line of at most ${MAX_RULE_LENGTH} characters, When and Why included.`,
    );
  }
  rules.push(
    "6. Do not store secrets or sensitive personal data: passwords, API keys, tokens, private keys, payment card numbers, IBANs, ID and tax codes, health information, private details about other people. If useful, write only where such data is kept (e.g. 'in the password manager'). Treat everything here as readable by anyone if the repository leaked. If the user asks to save such data, warn them first; if they explicitly insist, it is their choice: pass allow_sensitive: true.",
  );
  if (session.canWrite) {
    rules.push(
      `7. Write for the next reader. A project file, and any note that tracks work in progress (a plan, say), starts with a one-line summary, then Status and Next steps, kept current; date decisions (YYYY-MM-DD) and say what they replace. Say each fact once: change or delete what is no longer true instead of adding to it. Give lessons and journal entries a title. Keep files short: move rarely needed detail into its own note.` +
        (session.noteSizeMode === "refuse" ? ` A write that takes a note past ${formatKb(session.noteSizeLimit ?? NOTE_LIMIT_DEFAULT)} is refused.` : ""),
    );
  } else {
    rules.push("This connection is read-only: when something should be saved, tell the user instead.");
  }
  if (session.folders) {
    rules.push(
      `This connection sees only ${CONTEXT_FILE}, ${proposalsFile} and ${describeFolders(session.folders)}: the user keeps the other notes from it. Do not guess what they contain.`,
    );
  }
  return rules.join("\n");
}

/** "projects/work/, journal/ and the notes outside folders", for the rules and the index. */
export function describeFolders(folders: readonly string[]): string {
  const named = folders.filter(Boolean);
  const parts = [...named, ...(folders.includes("") ? ["the notes outside folders"] : [])];
  return parts.length ? parts.join(", ") : "no other note";
}

/** Which notes a connection sees: all of them, or its folders plus context.md and the proposals file. */
export function visibleTo(session: Session): (path: string) => boolean {
  const always = [CONTEXT_FILE, session.proposalsFile ?? PROPOSALS_FILE];
  return (path) => canSee(path, session.folders, always);
}

/** The proposals the user discarded lately, with their reasons, from the proposals file's history. */
async function recentlyDeclined(store: GitHubStore, proposalsFile: string): Promise<Array<{ rule: string; reason: string | null }>> {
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
}

/** The memory's language, told by its projects folder (each language has its own); Italian by default. */
const memoryLangOfSession = (session: Session): Lang =>
  MEMORY_LANGS.find((lang) => LAYOUTS[lang].projects === (session.projectsFolder ?? PROJECTS_FOLDER)) ?? "it";
const layoutOfSession = (session: Session): Layout => LAYOUTS[memoryLangOfSession(session)];

/** Where finished notes go: archive/ in an English memory, archivio/ in an Italian one, and so on. */
const archiveFolderOf = (session: Session) => layoutOfSession(session).archive;

/** One issue of the memory's health, said to the assistant that can fix it. */
function careLine(issue: Issue, contextProtected: boolean, proposalsFile: string): string {
  switch (issue.kind) {
    case "contextLarge":
      return `- ${issue.path} is at ${issue.percent}% of its size limit: past it, assistants get it cut. Move project rules into their projects${contextProtected ? ` (propose it in ${proposalsFile})` : ""}.`;
    case "indexFull":
      return `- ${issue.count} notes: this index stops at ${issue.limit}. Archive finished projects.`;
    case "noteLarge":
      return `- ${issue.path} is ${issue.kb} KB: move the rarely needed parts into a note of their own, linked from it.`;
    case "noSummary":
      return `- ${issue.path} has no one-line summary under its title: this index shows only its name.`;
    case "stale":
      return `- ${issue.path} hasn't changed in ${issue.days} days: bring its status up to date, or archive it if it is finished.`;
    case "untitled":
      return `- ${issue.path}: ${issue.count} ${issue.count === 1 ? "entry" : "entries"} without a title.`;
    case "brokenLink":
      return `- ${issue.path} links to ${issue.target}, which doesn't exist.`;
  }
}

/** A project's note and the lessons that mention it, for memory_context's project. */
function projectSection(files: Record<string, { content: string }>, wanted: string, session: Session): string[] {
  const name = fold(wanted.trim()).replace(/\.md$/, "");
  const projectPaths = Object.keys(files).filter(isProject);
  const path =
    projectPaths.find((p) => fold(p) === `${name}.md` || fold(p) === name) ??
    projectPaths.find((p) => fold(p.split("/").pop()!.replace(/\.md$/, "")) === slugOf(name)) ??
    projectPaths.find((p) => fold(titleOf(files[p]!.content)) === name) ??
    projectPaths.find((p) => fold(titleOf(files[p]!.content)).includes(name) || fold(p).includes(slugOf(name)));
  if (!path) return [`## Project "${wanted}"`, "No project note matches it: the index above lists them."];
  const content = files[path]!.content;
  const title = titleOf(content) || path;
  const words = new Set([...fold(title).split(/[^\p{L}\p{N}]+/u), ...slugOf(title).split("-")].filter((w) => w.length >= 4));
  const lessons = files[session.lessonsFile ?? layoutOfSession(session).lessons];
  const related = (lessons?.content.split(/^(?=### )/m) ?? [])
    .filter((entry) => entry.startsWith("### ") && [...words].some((w) => fold(entry).includes(w)))
    .slice(-5);
  return [
    `## ${path} (the project)`,
    content.length > CONTEXT_LIMIT ? `${content.slice(0, CONTEXT_LIMIT)}\n\n[…truncated: read the full file with memory_read]` : content.trim(),
    ...(related.length ? ["", `## Lessons that mention ${title}`, ...related.map((r) => r.trim())] : []),
  ];
}

/**
 * What memory_context returns to a connection: its rules of use, context.md, the
 * proposals it should know about and the index of the notes it sees. The owner's
 * Connections page shows the same text ("what it sees").
 */
export async function memoryContextText(store: GitHubStore, session: Session, project?: string): Promise<string> {
  const proposalsFile = session.proposalsFile ?? PROPOSALS_FILE;
  const visible = visibleTo(session);
  // Only connections that can fix the memory hear what needs care; the file dates cost one GitHub request per commit, cached.
  const tidies = session.canWrite && !session.proposeOnly;
  const snapshot = store.snapshot();
  const noChanges: Record<string, FileChange> = {};
  const [{ commit, files: all }, declined, changes] = await Promise.all([
    snapshot,
    recentlyDeclined(store, proposalsFile),
    tidies ? snapshot.then(() => store.lastChanges()).catch(() => noChanges) : noChanges, // after the snapshot, which it reuses
  ]);
  const files = Object.fromEntries(Object.entries(all).filter(([p]) => visible(p)));
  const paths = Object.keys(files).sort((a, b) => a.localeCompare(b));
  const context = files[CONTEXT_FILE];
  const access = !session.canWrite ? "read only" : session.proposeOnly ? "propose only" : "read and write";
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
  if (tidies) {
    // Over the whole memory, so a link to a note this connection can't see isn't called broken; then only what it sees.
    const issues = healthOf(all, changes, { context: CONTEXT_LIMIT, index: INDEX_LIMIT, note: session.noteSizeLimit ?? NOTE_LIMIT_DEFAULT }).filter((i) =>
      "path" in i ? visible(i.path) : !session.folders,
    );
    if (issues.length) {
      lines.push(
        "## Needs care",
        `What makes this memory harder to use. Don't fix it unasked, and don't interrupt the user's task for it: when a task ends, mention it in one line and offer to tidy. Fix only what the user agrees to, and archive finished notes (move them under ${archiveFolderOf(session)}) rather than delete them.`,
        ...issues.slice(0, CARE_LIMIT).map((i) => careLine(i, contextProtected, proposalsFile)),
        ...(issues.length > CARE_LIMIT ? [`…and ${issues.length - CARE_LIMIT} more.`] : []),
        "",
      );
    }
  }
  const listed = paths.filter((p) => !isArchived(p));
  const archived = paths.length - listed.length;
  lines.push(
    `## Index (${listed.length} files)`,
    ...listed.slice(0, INDEX_LIMIT).map((p) => {
      const content = files[p]!.content;
      const summary = p === CONTEXT_FILE ? null : summaryOf(content);
      return `- ${p} — ${titleOf(content) || "(untitled)"}${summary ? `: ${summary}` : ""} (${kb(content)})`;
    }),
  );
  if (listed.length > INDEX_LIMIT) lines.push(`…and ${listed.length - INDEX_LIMIT} more: use memory_search with a folder.`);
  if (archived) {
    const folders = [...new Set(paths.filter(isArchived).map((p) => p.split("/")[0]))].join(", ");
    lines.push(`Archived: ${archived} more notes in ${folders}/, left out of this index; search there (memory_search with the folder) when an old project comes up.`);
  }
  if (project) lines.push("", ...projectSection(files, project, session));
  return lines.join("\n");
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

/**
 * The tools' input schemas, built once per isolate and reused by every request (one set per
 * projects folder, which some descriptions name). Building them on each request took about
 * a fifth of a request's CPU in a fresh isolate, where code still runs in V8's interpreter.
 */
const schemaCache = new Map<string, ReturnType<typeof buildSchemas>>();

function schemasFor(projects: string) {
  let schemas = schemaCache.get(projects);
  if (!schemas) schemaCache.set(projects, (schemas = buildSchemas(projects)));
  return schemas;
}

// Built when the Worker starts, for every language's project folder, rather than during
// the first request of each fresh isolate.
for (const layout of Object.values(LAYOUTS)) schemasFor(layout.projects);

function buildSchemas(projects: string) {
  const pathField = pathFieldFor(projects);
  return {
    context: z.object({
      project: z
        .string()
        .max(200)
        .optional()
        .describe(`A project to load as well: its file or its title, e.g. "${projects}string-tuner.md" or "String Tuner".`),
    }),
    search: z.object({
      query: z.string().min(2).max(300).describe("Words to look for."),
      folder: z.string().max(200).optional().describe(`Only search inside this folder, e.g. "${projects.replace(/\/$/, "")}".`),
      limit: z.number().int().min(1).max(25).optional().describe("Maximum results (default 10)."),
    }),
    read: z.object({ path: pathField }),
    history: z.object({
      path: pathField.optional(),
      limit: z.number().int().min(1).max(30).optional().describe("How many changes (default 10)."),
    }),
    write: z.object({
      path: pathField,
      content: z.string().max(200_000).describe("The complete new Markdown content of the file."),
      reason: reasonField,
      version: versionField.optional().describe("Required when the file already exists: the version from memory_read."),
      allow_sensitive: allowSensitiveField,
    }),
    edit: z.object({
      path: pathField,
      old_text: z.string().min(1).max(50_000).describe("The exact text to replace, as memory_read returned it. It must appear once in the file."),
      new_text: z.string().max(50_000).describe("The text to put in its place; empty deletes it."),
      reason: reasonField,
      version: versionField.optional().describe("Optional: the version from memory_read, to refuse the edit if the file changed since."),
      allow_sensitive: allowSensitiveField,
    }),
    append: z.object({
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
    }),
    remove: z.object({ path: pathField, version: versionField, reason: reasonField }),
  };
}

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

const kb = (text: string) => `${(byteSize(text) / 1024).toFixed(1)} KB`;
const short = (sha: string) => sha.slice(0, 7);

export function registerMemoryTools(server: McpServer, store: GitHubStore, session: Session): void {
  const proposalsFile = session.proposalsFile ?? PROPOSALS_FILE;
  const projects = session.projectsFolder ?? PROJECTS_FOLDER;
  const schemas = schemasFor(projects);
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

  /** Notes outside the connection's folders do not exist for it. */
  const visible = visibleTo(session);

  const notFound = async (path: string): Promise<never> => {
    const { files } = await store.snapshot();
    const words = fold(path.replace(/\.md$/i, "")).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3);
    const similar = Object.keys(files)
      .filter((p) => visible(p) && words.some((w) => fold(p).includes(w)))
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
        "Call this first, at the start of any conversation where the user's background, rules, preferences or projects could matter, and before saving anything. Returns the rules for using this shared memory (the same for every AI assistant), the user's global rules and profile (context.md), and the index of every memory file. To resume work on a project, name it: its note and the lessons that mention it come along.",
      inputSchema: schemas.context,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ project }) => run(() => memoryContextText(store, session, project)),
  );

  server.registerTool(
    "memory_search",
    {
      title: "Search the shared memory",
      description:
        "Search across all memory files by keyword (ignores case and accents) and, when it is on, by meaning: it then also finds notes written with other words or in another language. Returns the best-matching files with a snippet. Use it before answering questions about the user's past work, and before creating a new file.",
      inputSchema: schemas.search,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ query, folder, limit }) =>
      run(async () => {
        const { files } = await store.snapshot();
        const contents = new Map(Object.entries(files).flatMap(([p, f]) => (visible(p) ? [[p, f.content] as const] : [])));
        const prefix = normalizePrefix(folder);
        let keyword: ReturnType<typeof searchFiles> = [];
        try {
          keyword = searchFiles(contents, query, { prefix, limit: 25 });
        } catch (error) {
          // A query without a real word: search by meaning may still understand it.
          if (!session.semantic) throw error;
        }
        const { hits } = session.semantic
          ? await hybridSearch(session.semantic, contents, query, keyword, { allow: (p) => !prefix || p.startsWith(prefix), limit: limit ?? 10 })
          : { hits: keyword.slice(0, limit ?? 10).map((h) => ({ ...h, byMeaning: false })) };
        if (hits.length === 0) return `No matches for "${query}". Try other words, or memory_context for the index.`;
        return hits.map((h, i) => `${i + 1}. ${h.path} (score ${h.score}${h.byMeaning ? ", by meaning" : ""})\n   ${h.snippet}`).join("\n");
      }),
  );

  server.registerTool(
    "memory_read",
    {
      title: "Read a memory file",
      description: "Returns a memory file's full content and its version (needed to change or delete it).",
      inputSchema: schemas.read,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ path }) =>
      run(async () => {
        const normalized = normalizePath(path);
        const file = visible(normalized) ? await store.read(normalized) : undefined;
        if (!file) return notFound(normalized);
        return `path: ${normalized}\nversion: ${file.version}\n---\n${file.content}`;
      }),
  );

  server.registerTool(
    "memory_history",
    {
      title: "Recent changes",
      description: "Lists recent changes to the whole memory or to one file: when, why, and which assistant made them.",
      inputSchema: schemas.history,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ path, limit }) =>
      run(async () => {
        const normalized = path ? normalizePath(path) : undefined;
        if (normalized && !visible(normalized)) return notFound(normalized);
        const commits = normalized || !session.folders ? await store.history(normalized, limit ?? 10) : await scopedHistory(limit ?? 10);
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

  /** The whole memory's history, for a connection that sees only some folders: theirs, merged. */
  const scopedHistory = async (limit: number) => {
    const { files } = await store.snapshot();
    const roots = Object.keys(files).filter((p) => !p.includes("/") && visible(p));
    const places = [...(session.folders ?? []).filter(Boolean).map((f) => f.replace(/\/$/, "")), ...roots].slice(0, 10);
    const lists = await Promise.all(places.map((place) => store.history(place, limit)));
    const seen = new Set<string>();
    return lists
      .flat()
      .filter((c) => !seen.has(c.sha) && seen.add(c.sha))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, limit);
  };

  // ---- notes as resources: an app can attach one to a conversation ("@" in Claude) ----

  const noteUri = (path: string) => `memory://notes/${path.split("/").map(encodeURIComponent).join("/")}`;
  server.registerResource(
    "note",
    new ResourceTemplate("memory://notes/{+path}", {
      list: async () => {
        const { files } = await store.snapshot();
        return {
          resources: Object.keys(files)
            .filter(visible)
            .sort((a, b) => a.localeCompare(b))
            .map((p) => ({ uri: noteUri(p), name: p, title: titleOf(files[p]!.content) || p, mimeType: "text/markdown" })),
        };
      },
      complete: {
        path: async (value) =>
          Object.keys((await store.snapshot()).files)
            .filter((p) => visible(p) && p.startsWith(value))
            .slice(0, 50),
      },
    }),
    { title: "Memory note", description: "A note of the shared memory, as Markdown.", mimeType: "text/markdown" },
    async (uri, { path }) => {
      const normalized = normalizePath(decodeURIComponent(String(path)));
      const file = visible(normalized) ? await store.read(normalized) : undefined;
      if (!file) throw new MemoryError(`"${normalized}" does not exist.`);
      return { contents: [{ uri: uri.href, mimeType: "text/markdown", text: file.content }] };
    },
  );

  if (!session.canWrite) return;

  // ---- write tools (only for connections approved with write access) ---------

  // Repeated in every write tool's description: every client shows tool descriptions to its model,
  // even when it never called memory_context. The server also enforces what can be detected.
  const PROTECTED_NOTE =
    ` Write short, durable facts; give each rule its scope (when it applies) and reason, on one line of at most ${MAX_RULE_LENGTH} characters.` +
    " Never include secrets or sensitive personal data (passwords, keys, tokens, card numbers, IBANs, ID or tax codes," +
    " health information, private details about other people): this memory must be safe even if it leaked." +
    " Only if the user explicitly insists after your warning, set allow_sensitive." +
    ` Protected files (${session.protectedPaths.join(", ") || "none"}) can only be changed by the user: suggest adding, changing or removing a line with memory_append on ${proposalsFile}.`;

  /** The owner's size per note, when Settings refuses past it (context.md has its own limit). */
  const checkNoteLimit = (path: string, content: string, before: string | undefined) => {
    if (session.noteSizeMode === "refuse" && path !== CONTEXT_FILE) assertNoteLimit(path, content, before, session.noteSizeLimit ?? NOTE_LIMIT_DEFAULT);
  };

  /** A proposal whose rule can't fit on one line is refused while the assistant can still split it. */
  const checkProposals = async (block: string) => {
    const lang = memoryLangOfSession(session);
    for (const proposal of await parseProposals(block)) {
      if (proposal.kind === "remove") continue;
      const length = singleLine(formatRule(proposal, lang)).length;
      if (length > MAX_RULE_LENGTH) {
        throw new MemoryError(
          `Refused: the rule "${oneLine(proposal.rule, 60)}" would be ${length} characters with its When and Why; a rule is one line of at most ${MAX_RULE_LENGTH}. ` +
            "Shorten it, or split it into several proposals, one entry each.",
        );
      }
    }
  };

  /** Enforced here, in the server, so it holds the same way for every client. */
  const assertWritable = (path: string, appending = false) => {
    if (!visible(path)) {
      throw new MemoryError(`"${path}" is outside the notes this connection can use (${describeFolders(session.folders ?? [])}). Do not try to change it another way.`);
    }
    if (session.proposeOnly && !(appending && path === proposalsFile)) {
      throw new MemoryError(
        `This connection can only propose changes. Use memory_append on ${proposalsFile}, one entry per change: ${PROPOSAL_FORMAT} ` +
          "Then tell the user it awaits their approval.",
      );
    }
    if (isProtected(path, session.protectedPaths)) {
      throw new MemoryError(
        `"${path}" is protected: only the user can change it. Do not try to change it another way. ` +
          `To suggest the change, use memory_append on ${proposalsFile}, one entry per change: ${PROPOSAL_FORMAT} ` +
          "Then tell the user it awaits their approval.",
      );
    }
  };

  // A propose-only connection changes notes only through proposals (memory_append below).
  if (!session.proposeOnly) {
    server.registerTool(
      "memory_write",
      {
        title: "Create or replace a memory file",
        description:
          "Creates a new file, or replaces an existing one with new full content. To replace a file you must pass the version you got from memory_read, so you never overwrite a change made by another assistant. Prefer updating an existing file over creating a near-duplicate." +
          PROTECTED_NOTE,
        inputSchema: schemas.write,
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
          checkNoteLimit(normalized, content, existing?.content);
          const result = await store.put(normalized, content, { version, message: commitMessage(reason, overridden), author });
          return `${existing ? "Updated" : "Created"} ${normalized} · version ${result.version} · commit ${short(result.commit)}${overrideNote(overridden)}`;
        }),
    );

    server.registerTool(
      "memory_edit",
      {
        title: "Edit part of a memory file",
        description:
          "Replaces one passage of a file and keeps the rest as it is: copy old_text exactly from memory_read, with enough around it to appear only once; an empty new_text deletes the passage. Prefer it to memory_write for any change smaller than the whole file." +
          PROTECTED_NOTE,
        inputSchema: schemas.edit,
        annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
      },
      ({ path, old_text, new_text, reason, version, allow_sensitive }) =>
        run(async () => {
          const normalized = normalizePath(path);
          assertWritable(normalized);
          const overridden = sensitiveCheck([["new_text", new_text], ["reason", reason]], allow_sensitive);
          const existing = await store.read(normalized);
          if (!existing) return notFound(normalized);
          if (version && existing.version !== version) {
            throw new ConflictError(`"${normalized}" changed since you read it. Read it again and retry.`);
          }
          // A file saved with Windows line endings still matches a passage copied with plain ones.
          const crlf = existing.content.includes("\r\n") && !old_text.includes("\r\n");
          const from = crlf ? old_text.replace(/\n/g, "\r\n") : old_text;
          const to = crlf ? new_text.replace(/\r?\n/g, "\r\n") : new_text;
          const count = existing.content.split(from).length - 1;
          if (count === 0) throw new MemoryError(`old_text is not in "${normalized}". Read the file again with memory_read and copy the passage exactly.`);
          if (count > 1) throw new MemoryError(`old_text appears ${count} times in "${normalized}": include more of the text around it, so it appears once.`);
          const content = existing.content.replace(from, () => to);
          if (content === existing.content) return `No change: "${normalized}" already has this text.`;
          assertSize(content);
          checkNoteLimit(normalized, content, existing.content);
          const result = await store.put(normalized, content, { version: existing.version, message: commitMessage(reason, overridden), author });
          return `Edited ${normalized} · version ${result.version} · commit ${short(result.commit)}${overrideNote(overridden)}`;
        }),
    );

  }

  server.registerTool(
    "memory_append",
    {
      title: "Append to a memory file",
      description:
        "Adds text at the end of a file, creating it if needed, without having to read it first. Best for logs: lessons learned, journal, session notes, rule proposals. By default the entry gets a heading with today's date and this connection's name." +
        PROTECTED_NOTE,
      inputSchema: schemas.append,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    ({ path, text, reason, title, dated, allow_sensitive }) =>
      run(async () => {
        const normalized = normalizePath(path);
        assertWritable(normalized, true);
        const overridden = sensitiveCheck([["text", text], ["reason", reason]], allow_sensitive);
        const date = new Date().toISOString().slice(0, 10);
        const heading = [title && oneLine(title, 100), date, oneLine(session.label, 60)].filter(Boolean).join(" · ");
        const block = dated === false ? text.trim() : `### ${heading}\n\n${text.trim()}`;
        if (normalized === proposalsFile) await checkProposals(block);
        const result = await store.append(normalized, block, {
          message: commitMessage(reason, overridden),
          author,
          check: (next, before) => checkNoteLimit(normalized, next, before),
        });
        return `${result.created ? "Created" : "Appended to"} ${normalized} · version ${result.version} · commit ${short(result.commit)}${overrideNote(overridden)}`;
      }),
  );

  if (session.proposeOnly) return;

  server.registerTool(
    "memory_delete",
    {
      title: "Delete a memory file",
      description:
        "Deletes a file (it stays recoverable in the repository's git history). Pass the version from memory_read. Use it for obsolete or duplicate files, after moving their content elsewhere." +
        PROTECTED_NOTE,
      inputSchema: schemas.remove,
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

  registerPrompts(server, session);
}

/**
 * Ready-made requests an app can offer as commands (Claude shows them as slash commands):
 * the routines that keep the memory useful, the same for every assistant.
 */
/** The prompts' arguments, built once per isolate like the tools' schemas. */
const WRAP_UP_ARGS = { project: z.string().max(200).optional().describe("The project worked on, if not obvious from the conversation.") };
const START_PROJECT_ARGS = {
  name: z.string().min(1).max(100).describe("The project's name."),
  summary: z.string().max(200).optional().describe("One line: what it is and for whom."),
};

function registerPrompts(server: McpServer, session: Session): void {
  const projects = session.projectsFolder ?? PROJECTS_FOLDER;
  const lessons = session.lessonsFile ?? "lezioni.md";
  const journal = session.journalFolder ?? "diario/";
  const template = session.projectTemplate ?? `${projects}_modello.md`;
  const proposals = session.proposalsFile ?? PROPOSALS_FILE;
  const archive = archiveFolderOf(session);
  const ask = (text: string) => ({ messages: [{ role: "user" as const, content: { type: "text" as const, text } }] });

  server.registerPrompt(
    "wrap_up_session",
    {
      title: "Wrap up the session",
      description: "Saves what this conversation changed: the project's status, next steps and decisions, lessons learned, a journal entry.",
      argsSchema: WRAP_UP_ARGS,
    },
    ({ project }) =>
      ask(
        [
          "Wrap up this session in the shared memory (call memory_context first if you have not yet).",
          `1. In the project's note (${projects}<name>.md${project ? `; the project: ${oneLine(project, 100)}` : ""}), update Status (where things stand now, in a line or two), Next steps (tick what is done, add what comes next) and Decisions (YYYY-MM-DD: what was decided and why, saying what it replaces). Use memory_edit for each change.`,
          `2. For anything learned that will help in other projects, add an entry to ${lessons} with memory_append and a title: Problem, When, Fix, Proof.`,
          `3. Add a short entry to this month's journal (${journal}YYYY-MM.md) with memory_append and a title: what was done, what is still open.`,
          `4. If a rule in a protected file should be added, changed or removed, propose it in ${proposals}.`,
          "Save only durable facts, and nothing sensitive. Then tell me in three short lines what you saved and where.",
        ].join("\n"),
      ),
  );

  server.registerPrompt(
    "start_project",
    {
      title: "Start a project",
      description: "Creates a project note from the template, filled in with what is known so far.",
      argsSchema: START_PROJECT_ARGS,
    },
    ({ name, summary }) => {
      const title = oneLine(name, 100);
      return ask(
        [
          `Start a new project note for "${title}" in the shared memory.`,
          `1. Read the template with memory_read ("${template}") and search the memory (memory_search) for anything already written about it.`,
          `2. Create ${projects}${slugOf(title) || "project"}.md with memory_write, following the template: a one-line summary under the title${summary ? ` (${oneLine(summary, 200)})` : ""}, then Status, Next steps and Goal with what you know from this conversation. Leave out what you do not know instead of inventing it.`,
          `3. ${CONTEXT_FILE} lists the active projects and only I can change it: propose adding "${title}" in ${proposals} (Section: the active projects).`,
          "Then show me the note's path and its first lines.",
        ].join("\n"),
      );
    },
  );

  server.registerPrompt(
    "tidy_memory",
    {
      title: "Tidy the memory",
      description: "Fixes what the memory's health check finds, merges duplicates, removes what is no longer true and archives finished notes, asking before moving or deleting files.",
    },
    () =>
      ask(
        [
          `Tidy the shared memory, carefully. Start with memory_context: its "Needs care" list says where to begin; then read the largest notes.`,
          "- Merge near-duplicates: keep each fact in one place and point the others to it.",
          "- Remove facts that are no longer true (git keeps them); keep decisions, marking the ones that were replaced.",
          "- Make each project and plan note start with a one-line summary, then Status and Next steps.",
          "- Move long, rarely needed detail into a note of its own, linked from where it was.",
          `- Archive finished projects and plans: write each one under ${archive} with memory_write, delete the original with memory_delete, and fix the links to it.`,
          '- Give untitled lessons and journal entries a title: "### <title> · <date> · <who>".',
          `Use memory_edit for each change, with a clear reason; for protected files, write proposals in ${proposals} instead. Ask me before archiving or deleting any file. At the end, list what you changed, note by note, and what you left for me to decide.`,
        ].join("\n"),
      ),
  );
}

/** A note's file name from its title: "String Tuner" → "string-tuner". */
function slugOf(text: string): string {
  return fold(text)
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
