/**
 * What the owner's Today view reads from the whole memory: the projects with their
 * status and open next steps, the links between notes, what needs care (health, which
 * memory_context also gives the assistants that can fix it), and memories pasted from
 * another assistant. Pure functions over the memory's files: they
 * cost no GitHub request beyond the snapshot.
 */

import { byteSize } from "./bytes.ts";
import { NOTE_LIMIT_DEFAULT } from "./guard.ts";
import { CONTEXT_FILE } from "./layouts.ts";
import { resolveLink } from "./links.ts";
import { remembered } from "./memo.ts";
import { statusOf, summaryOf, titleOf } from "./search.ts";
import { type OpenStep, openSteps } from "./sections.ts";
import { codeFence, fold, splitLines, weightOf, withoutCode } from "./text.ts";
import { isArchived, isJournal, isLessons, isProject } from "./vocabulary.ts";

type Files = Record<string, { content: string }>;
type Changes = Record<string, { date?: string | null } | undefined>;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

// ---- links between notes ---------------------------------------------------------------------

/** The .md targets a note's text names: its Markdown links (web addresses left out) and the paths in backticks. */
const linkTargets = remembered((content: string) => ({
  linked: [...withoutCode(content).matchAll(/\]\(\s*<?([^)\s>]+?\.md)>?(?:#[^)]*)?\s*\)/gi)].map((m) => m[1]!).filter((t) => !/^[a-z][a-z0-9+.-]*:/i.test(t)),
  mentioned: [...content.matchAll(/`([^`\s]+\.md)`/g)].map((m) => m[1]!),
}));

/** The notes one note links to (Markdown links, and paths written in backticks), and the links that lead nowhere. */
export function linksOf(path: string, content: string, paths: ReadonlySet<string>): { links: string[]; broken: string[] } {
  const links = new Set<string>();
  const broken = new Set<string>();
  const { linked, mentioned } = linkTargets(content);
  for (const raw of linked) {
    const target = resolveLink(path, raw, paths);
    (paths.has(target) ? links : broken).add(target);
  }
  // A path in backticks is a mention when it names a note; otherwise it is an example ("projects/<name>.md").
  for (const target of mentioned) if (paths.has(target)) links.add(target);
  links.delete(path);
  return { links: [...links], broken: [...broken] };
}

/** The notes that link to this one. */
export function backlinksOf(path: string, files: Files): Array<{ path: string; title: string }> {
  const paths = new Set(Object.keys(files));
  return Object.keys(files)
    .filter((p) => p !== path && linksOf(p, files[p]!.content, paths).links.includes(path))
    .sort((a, b) => a.localeCompare(b))
    .map((p) => ({ path: p, title: titleOf(files[p]!.content) || p }));
}

// ---- projects, for Today ----------------------------------------------------------------------

export interface ProjectCard {
  path: string;
  /** To tick a next step or archive the project from Today. */
  version: string | null;
  title: string;
  status: string | null;
  summary: string | null;
  /** The first open next steps; `open` counts them all. */
  next: OpenStep[];
  open: number;
  updated: string | null;
}

/** The projects that are not archived, most recently changed first. */
export function projectsOf(files: Record<string, { content: string; version?: string }>, changes: Changes): ProjectCard[] {
  return Object.keys(files)
    .filter((p) => isProject(p) && !isArchived(p))
    .map((path) => {
      const content = files[path]!.content;
      const steps = openSteps(content);
      return {
        path,
        version: files[path]!.version ?? null,
        title: titleOf(content) || path,
        status: statusOf(content, 140),
        summary: summaryOf(content),
        next: steps.slice(0, 3),
        open: steps.length,
        updated: changes[path]?.date ?? null,
      };
    })
    .sort((a, b) => (b.updated ?? "").localeCompare(a.updated ?? "") || a.path.localeCompare(b.path));
}

// ---- health ------------------------------------------------------------------------------------

export type Issue =
  | { kind: "contextLarge"; path: string; percent: number }
  | { kind: "noteLarge"; path: string; kb: number }
  | { kind: "noSummary"; path: string }
  | { kind: "stale"; path: string; days: number }
  | { kind: "untitled"; path: string; count: number }
  | { kind: "brokenLink"; path: string; target: string }
  | { kind: "indexFull"; count: number; limit: number };

const STALE_DAYS = 60;

/** A notebook's entries whose heading starts with a bare date, with no title before it. */
const untitledEntries = remembered(
  (content: string) => [...content.matchAll(/^###\s+(.+)$/gm)].filter((m) => DATE.test(m[1]!.split(" · ")[0]!.trim())).length,
);
const DAY = 86_400_000;

/** What makes the memory harder to use, most important first: each issue says where to look. `note`: the owner's size per note (Settings). */
export function healthOf(files: Files, changes: Changes, limits: { context: number; index: number; note?: number }, now = Date.now()): Issue[] {
  const largeNote = limits.note ?? NOTE_LIMIT_DEFAULT;
  const issues: Issue[] = [];
  const live = Object.keys(files).filter((p) => !isArchived(p));
  const paths = new Set(Object.keys(files));
  const context = files[CONTEXT_FILE]?.content ?? "";
  if (context.length > limits.context * 0.8) {
    issues.push({ kind: "contextLarge", path: CONTEXT_FILE, percent: Math.round((context.length / limits.context) * 100) });
  }
  if (live.length > limits.index * 0.9) issues.push({ kind: "indexFull", count: live.length, limit: limits.index });
  const bytes = (p: string) => byteSize(files[p]!.content);
  live
    .filter((p) => p !== CONTEXT_FILE && bytes(p) > largeNote)
    .sort((a, b) => bytes(b) - bytes(a))
    .slice(0, 5)
    .forEach((path) => issues.push({ kind: "noteLarge", path, kb: Math.round(bytes(path) / 1024) }));
  // A project, or any other note that states a status (a plan, say): what it claims goes out of date.
  const tracked = (p: string) => isProject(p) || (p !== CONTEXT_FILE && !p.split("/").pop()!.startsWith("_") && statusOf(files[p]!.content) !== null);
  for (const path of live.filter(tracked)) {
    const updated = changes[path]?.date;
    if (updated && now - Date.parse(updated) > STALE_DAYS * DAY) issues.push({ kind: "stale", path, days: Math.floor((now - Date.parse(updated)) / DAY) });
  }
  for (const path of live.filter(isProject)) if (!summaryOf(files[path]!.content)) issues.push({ kind: "noSummary", path });
  for (const path of live.filter((p) => isLessons(p) || isJournal(p))) {
    const count = untitledEntries(files[path]!.content);
    if (count) issues.push({ kind: "untitled", path, count });
  }
  const broken: Issue[] = [];
  for (const path of live) for (const target of linksOf(path, files[path]!.content, paths).broken) broken.push({ kind: "brokenLink", path, target });
  issues.push(...broken.slice(0, 10));
  return issues;
}

// ---- memories from another assistant ------------------------------------------------------------

/** What a memory's length may be, in letters: less says nothing, more is not one memory. */
const MEMORY_MIN = 8;
const MEMORY_MAX = 600;

/**
 * One memory per line, as ChatGPT and other assistants list them: bullets, numbers and headings
 * dropped, duplicates once. `skipped` counts the lines left out: too short, too long or past the limit.
 */
export function importLines(text: string, limit = 100): { lines: string[]; skipped: number } {
  const seen = new Set<string>();
  const lines: string[] = [];
  let skipped = 0;
  const inCode = codeFence();
  for (const raw of splitLines(text)) {
    if (inCode(raw) || /^\s*#/.test(raw)) continue;
    const line = raw
      .replace(/^\s*(?:[-*+•·]|\d+[.)])\s+/, "")
      .replace(/^\[[ xX]\]\s+/, "")
      .replace(/\s+/g, " ")
      .trim();
    const key = fold(line).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    if (weightOf(line) < MEMORY_MIN || line.length > MEMORY_MAX || lines.length >= limit) skipped++;
    else lines.push(line);
  }
  return { lines, skipped };
}
