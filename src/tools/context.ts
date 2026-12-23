/** memory_context: everything a connection should know at the start of a chat, in one text. */

import { byteSize } from "../bytes.ts";
import { healthOf, type Issue } from "../health.ts";
import { CONTEXT_FILE } from "../layouts.ts";
import { decisionOf, parseProposals, reasonOf } from "../proposals.ts";
import { isProtected } from "../protection.ts";
import { summaryOf, titleOf } from "../search.ts";
import type { FileChange, GitHubStore } from "../store.ts";
import { fold, slug, splitLines, weightOf } from "../text.ts";
import { isArchived, isProject } from "../vocabulary.ts";
import { memoryProtocol } from "./protocol.ts";
import { type Session, visibleTo } from "./session.ts";

/** How many notes the index lists, and how much of context.md (and of a project's note) is given whole. */
export const INDEX_LIMIT = 400;
export const CONTEXT_LIMIT = 30_000;
/** How many declined proposals memory_context lists. */
const DECLINED_LIMIT = 10;
/** How many issues memory_context's "Needs care" lists. */
const CARE_LIMIT = 10;

const kb = (text: string) => `${(byteSize(text) / 1024).toFixed(1)} KB`;
const whole = (content: string) =>
  content.length > CONTEXT_LIMIT ? `${content.slice(0, CONTEXT_LIMIT)}\n\n[…truncated: read the full file with memory_read]` : content;

/** The proposals the user discarded lately, with their reasons, from the proposals file's history. */
async function recentlyDeclined(store: GitHubStore, proposalsFile: string): Promise<Array<{ rule: string; reason: string | null }>> {
  try {
    return (await store.history(proposalsFile, 30))
      .flatMap((c) => {
        const decision = decisionOf(splitLines(c.message)[0] ?? "");
        return decision?.decision === "discarded" ? [{ rule: decision.rule, reason: reasonOf(c.message) }] : [];
      })
      .slice(0, DECLINED_LIMIT);
  } catch {
    return []; // the history is a courtesy: the memory still loads without it
  }
}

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

/** The project's note an assistant means by a path, a file name or a title, whole or in part; none for a name without letters or digits. */
function projectNamed(files: Record<string, { content: string }>, wanted: string): string | undefined {
  const name = fold(wanted.trim()).replace(/\.md$/, "");
  const key = slug(name);
  if (!key) return undefined;
  const paths = Object.keys(files).filter(isProject);
  const title = (path: string) => fold(titleOf(files[path]!.content));
  return (
    paths.find((path) => fold(path) === `${name}.md`) ??
    paths.find((path) => slug(path.split("/").pop()!.replace(/\.md$/i, "")) === key) ??
    paths.find((path) => title(path) === name) ??
    paths.find((path) => title(path).includes(name) || fold(path).includes(key))
  );
}

/** A project's note and the lessons that mention it, for memory_context's project. */
function projectSection(files: Record<string, { content: string }>, wanted: string, lessonsFile: string): string[] {
  const path = projectNamed(files, wanted);
  if (!path) return [`## Project "${wanted}"`, "No project note matches it: the index above lists them."];
  const content = files[path]!.content;
  const title = titleOf(content) || path;
  const words = new Set([...fold(title).split(/[^\p{L}\p{N}]+/u), ...slug(title).split("-")].filter((w) => weightOf(w) >= 4));
  const lessons = files[lessonsFile];
  const related = (lessons?.content.split(/^(?=### )/m) ?? [])
    .filter((entry) => entry.startsWith("### ") && [...words].some((w) => fold(entry).includes(w)))
    .slice(-5);
  return [
    `## ${path} (the project)`,
    whole(content.trim()),
    ...(related.length ? ["", `## Lessons that mention ${title}`, ...related.map((r) => r.trim())] : []),
  ];
}

/**
 * What memory_context returns to a connection: its rules of use, context.md, the
 * proposals it should know about and the index of the notes it sees. The owner's
 * Connections page shows the same text ("what it sees").
 */
export async function memoryContextText(store: GitHubStore, session: Session, project?: string): Promise<string> {
  const { mode, folders, settings, layout } = session;
  const proposalsFile = layout.proposals;
  const visible = visibleTo(session);
  // Only connections that can fix the memory hear what needs care; the file dates cost one GitHub request per commit, cached.
  const tidies = mode === "write";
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
  const access = { read: "read only", propose: "propose only", write: "read and write" }[mode];
  const contextProtected = isProtected(CONTEXT_FILE, settings.protectedPaths);
  const proposals = files[proposalsFile] ? (await parseProposals(files[proposalsFile].content)).length : 0;
  const lines = [
    "# Shared memory",
    `Repository ${store.repo} · commit ${commit.slice(0, 7)} · ${paths.length} files`,
    `This connection: "${session.label}" (${session.clientName}) · ${access}`,
    "",
    memoryProtocol(session),
    "",
    `## ${CONTEXT_FILE}${contextProtected ? " (global rules: only the user can change this file)" : ""}`,
    context
      ? whole(context.content)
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
    const issues = healthOf(all, changes, { context: CONTEXT_LIMIT, index: INDEX_LIMIT, note: settings.noteSizeLimit }).filter((i) =>
      "path" in i ? visible(i.path) : !folders,
    );
    if (issues.length) {
      lines.push(
        "## Needs care",
        `What makes this memory harder to use. Don't fix it unasked, and don't interrupt the user's task for it: when a task ends, mention it in one line and offer to tidy. Fix only what the user agrees to, and archive finished notes (move them under ${layout.archive}) rather than delete them.`,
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
    const archives = [...new Set(paths.filter(isArchived).map((p) => p.split("/")[0]))].join(", ");
    lines.push(`Archived: ${archived} more notes in ${archives}/, left out of this index; search there (memory_search with the folder) when an old project comes up.`);
  }
  if (project) lines.push("", ...projectSection(files, project, layout.lessons));
  return lines.join("\n");
}
