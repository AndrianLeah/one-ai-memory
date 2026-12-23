/**
 * A note's structure: its sections, their list items and table rows, and the edits that
 * change one line and leave the rest as it was. Pure functions over a note's text; what the
 * headings mean, in any language, comes from src/vocabulary.ts.
 */

import { type Lang, LAYOUTS } from "./layouts.ts";
import { type CodeLine, codeFence, editLines, eolOf, fold, headingOf, indentOf, isThematicBreak, LIST_MARKER, plainText, splitLines, stripMarkup, underlineOf, wordsOf } from "./text.ts";
import { isContext, isNextStepsHeading, isRulesHeading, isRulesSectionOf, splitScope } from "./vocabulary.ts";

// ---- lines ------------------------------------------------------------------------------------

/** A top-level list item, up to three spaces in: its marker, and its text. */
const MARKER = /^( {0,3}(?:[-*+]|\d+[.)])\s+)(.*)$/;
/** A quote or a comment: like a heading, it ends the paragraph above it. */
const QUOTE_OR_COMMENT = /^\s*(?:>|<!--)/;
const QUOTE = /^ {0,3}>/;
/** Text of the note's own, that a paragraph can start with: not code, HTML or the address of a link ("[1]: …"). */
const PARAGRAPH = /^ {0,3}(?!<|\[[^\]]+\]:)\S/;
/** A task's checkbox, at the start of its item's text. */
const CHECKBOX = /^\[[ xX]\]\s+/;
/** The line a template leaves to be filled in: "…", "[ ] …", "…  When: … Why: …". */
const PLACEHOLDER = /^(?:\[[ xX]\]\s+)?…(?:\s|$)/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_RULE = /^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/;

/** A line without the list markers it was copied with ("- ", "1. "): the note adds its own. */
export const unmarked = (text: string): string => text.trim().replace(/^(?:(?:[-*+]|\d+[.)])\s+)+/, "");

/**
 * A rule with when it applies and why, on one line, in the format of context.md and in the memory's language:
 * "What to do. When: … Why: …" ("Cosa fare. Quando: … Perché: …", "…。適用条件：…。理由：…。").
 */
export function ruleWithScope({ rule, when, why }: { rule: string; when: string | null; why: string | null }, lang: Lang): string {
  const { labels, colon, period, space } = LAYOUTS[lang];
  const sentence = (text: string) => (!text || /[.!?…。！？]$/.test(text) ? text : `${text}${period}`);
  const scope = (label: string, value: string | null) => (value?.trim() ? `${space}${label}${colon}${sentence(value.trim())}` : "");
  return `${sentence(unmarked(rule))}${scope(labels.when, when)}${scope(labels.why, why)}`.trim();
}

/** A table row's cells, or null when the line is not one. */
const cellsOf = (line: string): string[] | null =>
  /^\|.*\|$/.test(line.trim())
    ? line
        .trim()
        .slice(1, -1)
        .split(/(?<!\\)\|/)
        .map((cell) => cell.trim())
    : null;

/** A line as a list item's text: no list marker, and a table row's cells joined ("| a | b |" → "a · b"). */
export function plainLine(text: string): string {
  const line = unmarked(text);
  return cellsOf(line)?.filter(Boolean).join(" · ") ?? line;
}

/**
 * A line ("a · b" or "| a | b |") as a row of the table `like` is in: its indent, its number of
 * columns and, to replace it (`instead`), its empty cells left empty.
 */
function tableRow(line: string, like: string, instead = false): string {
  const model = cellsOf(like) ?? [];
  let cells = cellsOf(unmarked(line)) ?? unmarked(line).split(" · ").map((cell) => cell.trim().replace(/(?<!\\)\|/g, "\\|"));
  if (instead && cells.length < model.length && cells.length === model.filter(Boolean).length) {
    const given = [...cells];
    cells = model.map((cell) => (cell ? given.shift()! : ""));
  }
  while (cells.length < model.length) cells.push("");
  return `${/^\s*/.exec(like)![0]}| ${cells.join(" | ")} |`;
}

// ---- sections ----------------------------------------------------------------------------------

/** One top-level list item: lines [start, end) of the note, and its text without the marker. */
export interface Item {
  start: number;
  end: number;
  /** Where its own text ends: from here to `end` is what it holds (a nested list, code). */
  textEnd: number;
  /** Its own text on one line, whatever the lines it is written on. */
  text: string;
  /** Its number among the rules, as the note shows it (across their groups); null outside the rules, and for a template's "…". */
  n: number | null;
}

/** A heading, with the list items and table rows of its own (up to the next heading). */
export interface Section {
  /** "Global rules › Answers": the headings above it, without the note's title (#). */
  path: string;
  /** The heading's own words. */
  title: string;
  depth: number;
  /** The heading's line: the underline, when it is written over one. */
  line: number;
  /** The line of the next heading, or the end of the note. */
  end: number;
  /** Under a rules heading, or one itself. */
  rules: boolean;
  items: Item[];
  /** The body rows of its tables (not the header), as items with their cells joined: "a · b". Never rules. */
  rows: Item[];
}

/** Follows a note's headings in order, for a section's path and for whether it holds rules. */
function headingTrail(): { enter(depth: number, title: string): { path: string; rules: boolean; opensRules: boolean } } {
  const stack: Array<{ depth: number; title: string }> = [];
  let rulesDepth = 0;
  return {
    enter(depth, title) {
      while (stack.length && stack[stack.length - 1]!.depth >= depth) stack.pop();
      stack.push({ depth, title });
      // Deeper headings under a rules heading ("### Answers") group its rules.
      const opensRules = depth <= 3 && isRulesHeading(plainText(title)) && (!rulesDepth || depth <= rulesDepth);
      if (opensRules) rulesDepth = depth;
      else if (depth <= rulesDepth) rulesDepth = 0;
      const above = stack.filter((heading) => heading.depth > 1);
      return { path: (above.length ? above : stack).map((heading) => heading.title).join(" › "), rules: rulesDepth > 0, opensRules };
    },
  };
}

/** A line that starts something of its own, and never goes on with the text above it. */
const startsBlock = (line: string) => LIST_MARKER.test(line) || isThematicBreak(line) || QUOTE_OR_COMMENT.test(line);

/**
 * The list item that starts at a line. Its text goes on over the lines that follow it until a blank
 * line, code or another block (code it starts with is its text); the item itself goes on over all
 * that is nested in it, which starts at least as far in as its text does.
 */
function itemAt(lines: string[], code: Array<CodeLine | null>, start: number): Omit<Item, "n"> {
  const [, marker, text] = MARKER.exec(lines[start]!)!;
  const inside = indentOf(marker!.replace(/\S/g, " "));
  const isNested = (line: string) => indentOf(line) >= inside;
  const parts = [text!.trim()];
  let end = start + 1;
  if (code[start]) while (code[end] === "inside") end++;
  let textEnd: number | null = code[start] ? end : null;
  for (; end < lines.length; end++) {
    const line = lines[end]!;
    if (code[end] === "inside") continue;
    if (!line.trim()) {
      let next = end + 1;
      while (next < lines.length && !lines[next]!.trim()) next++;
      if (next === lines.length || !isNested(lines[next]!)) break;
      textEnd ??= end;
      end = next - 1;
    } else if (isNested(line)) {
      if (code[end] || startsBlock(line)) textEnd ??= end;
      else if (textEnd === null) parts.push(line.trim());
    } else if (code[end] || code[end - 1] || headingOf(line) || startsBlock(line)) break;
    else if (textEnd === null) parts.push(line.trim()); // its text, wrapped without an indent
  }
  return { start, end, textEnd: textEnd ?? end, text: parts.filter(Boolean).join(" ") };
}

/** The words of a heading written over its underline, on one line or more. */
const titleOver = (lines: string[]) => stripMarkup(lines.map((line) => line.trim()).join(" ")).trim();

export function sectionsOf(content: string): Section[] {
  const lines = splitLines(content);
  const sections: Section[] = [];
  const trail = headingTrail();
  const code = lines.map(codeFence());
  let n = 0;
  /** The line the text above started on, when this one may go on with it: underlined, it is a heading. Or that text is a quote's. */
  let paragraph: number | "quote" | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const above: number | "quote" | null = paragraph;
    paragraph = null;
    const depth = typeof above === "number" ? underlineOf(line) : null;
    const isItem = !depth && MARKER.test(line) && !isThematicBreak(line);
    if (code[i] === "inside" || (code[i] && !isItem)) continue;
    const from = depth ? Number(above) : i;
    const heading = depth ? { depth, title: titleOver(lines.slice(from, i)) } : headingOf(line);
    if (heading) {
      const { path, rules, opensRules } = trail.enter(heading.depth, heading.title);
      if (opensRules) n = 0;
      const previous = sections[sections.length - 1];
      if (previous) previous.end = from;
      sections.push({ path, title: heading.title, depth: heading.depth, line: i, end: lines.length, rules, items: [], rows: [] });
      continue;
    }
    const section = sections[sections.length - 1];
    if (section && TABLE_ROW.test(line)) {
      // Not the |---| line, nor the header above it.
      if (!TABLE_RULE.test(line) && !TABLE_RULE.test(lines[i + 1] ?? "")) section.rows.push({ start: i, end: i + 1, textEnd: i + 1, text: plainLine(line), n: null });
      continue;
    }
    if (isItem) {
      const item = itemAt(lines, code, i);
      section?.items.push({ ...item, n: section.rules && !isPlaceholder(item.text) ? ++n : null });
      i = item.end - 1;
    } else if (QUOTE.test(line)) paragraph = "quote";
    else if (line.trim() && !startsBlock(line)) paragraph = above ?? (PARAGRAPH.test(line) ? i : null);
  }
  return sections;
}

/** Whether an item is the line a template leaves to be filled in, and no line of the owner's. */
export const isPlaceholder = (text: string): boolean => PLACEHOLDER.test(stripMarkup(text));

/** A section's list items and table rows, in the note's order. */
export const linesOf = (section: Section): Item[] => [...section.items, ...section.rows].sort((a, b) => a.start - b.start);

/** A section's path as it is looked up: two that differ in case, accents or spaces are one name. */
const pathKey = (path: string): string => fold(path).replace(/\s+/g, " ").trim();
const samePath = (a: string, b: string) => pathKey(a) === pathKey(b);

/**
 * A section by its path ("Global rules › Answers") or by its own title ("Answers", "### Answers"). Of two with
 * one name, the one that has lines: a note may be called as its own rules are.
 */
export function sectionByName(sections: Section[], name: string): Section | null {
  const wanted = name.trim().replace(/^#{1,6}\s+/, "");
  const named = (nameOf: (section: Section) => string) => {
    const found = sections.filter((section) => samePath(nameOf(section), wanted));
    return found.find((section) => section.items.length) ?? found.find((section) => section.rows.length) ?? found[0];
  };
  return named((section) => section.path) ?? named((section) => section.title) ?? null;
}

/** The groups of rules the page has a place for a new one in: those with a list, the first of each name. */
export function ruleGroups(sections: Section[]): Section[] {
  const withList = sections.filter((section) => section.rules && section.items.length);
  return withList.filter((section, i) => withList.findIndex((one) => samePath(one.path, section.path)) === i);
}

/** Where a new rule goes when nobody chose: the last group of the rules that has some, as insertRule does. */
export function defaultGroup(content: string): string | null {
  const rules = sectionsOf(content).filter((s) => s.rules);
  return ([...rules].reverse().find((s) => s.items.length) ?? rules[0])?.path ?? null;
}

/**
 * The sections a line can go in: the rules and their groups, every other section with a list or a table,
 * and the one a proposal names (`also`) even while it is empty.
 */
export function groupsOf(
  content: string,
  also: string | null = null,
): Array<{ path: string; rules: boolean; items: Array<{ n: number | null; text: string }> }> {
  const sections = sectionsOf(content);
  const named = also ? sectionByName(sections, also) : null;
  return sections
    .filter((s) => s.rules || s.items.length || s.rows.length || s === named)
    .map((s) => ({ path: s.path, rules: s.rules, items: linesOf(s).flatMap(({ n, text }) => (isPlaceholder(text) ? [] : [{ n, text }])) }));
}

// ---- finding a line by its words ------------------------------------------------------------------

const comparable = (text: string) =>
  fold(text.replace(CHECKBOX, "").replace(/[*_`"“”«»]/g, ""))
    .replace(/\s+/g, " ")
    .replace(/[\s.;:,!?…。；：，！？]+$/, "")
    .trim();
/** The rule without its "When: … Why: …". */
const core = (text: string) => comparable(splitScope(text).rule || text);

/** How much two lines say the same thing: 1 the same words, a little less when only "When" and "Why" differ, 0 nothing in common. */
function likeness(a: string, b: string): number {
  const [pa, pb] = [comparable(a), comparable(b)];
  if (pa === pb) return 1;
  if (core(a) === core(b)) return 0.95;
  if (Math.min(pa.length, pb.length) >= 12 && (pa.startsWith(pb) || pb.startsWith(pa))) return 0.9;
  const [wa, wb] = [wordsOf(core(a)), wordsOf(core(b))];
  const shared = [...wa].filter((w) => wb.has(w)).length;
  return shared / (new Set([...wa, ...wb]).size || 1);
}

/**
 * The line a proposal changes or removes: the same text, its start, or nearly the same words.
 * In the section the proposal names (and those under it) first, then anywhere in the note.
 */
export function findItem(content: string, text: string, within: string | null = null): (Item & { path: string }) | null {
  const sections = sectionsOf(content);
  const scope = within ? sectionByName(sections, within) : null;
  const inScope = scope ? sections.filter((s) => s === scope || s.path.startsWith(`${scope.path} › `)) : [];
  return (inScope.length ? bestItem(inScope, text) : null) ?? bestItem(sections, text);
}

function bestItem(sections: Section[], text: string): (Item & { path: string }) | null {
  let best: (Item & { path: string }) | null = null;
  let score = 0.6;
  for (const section of sections) {
    for (const item of linesOf(section)) {
      const s = likeness(item.text, text);
      if (s > score || (s === score && !best)) {
        best = { ...item, path: section.path };
        score = s;
      }
    }
  }
  return best;
}

/**
 * The line with exactly this text, as the owner saw it: in the section it was seen in, else the only one
 * of the note. Null when several say it: a change must not land on another line.
 */
export function itemWithText(content: string, text: string, path: string | null): Item | null {
  const sections = sectionsOf(content);
  const saying = (among: Section[]) => among.flatMap(linesOf).filter((item) => item.text === text);
  const [seen] = saying(sections.filter((section) => section.path === path));
  if (seen) return seen;
  const [only, another] = saying(sections);
  return (!another && only) || null;
}

/** Whether a note already says this (the same words, give or take punctuation and "When/Why"). */
export function alreadySays(content: string, text: string): boolean {
  return sectionsOf(content).some((section) => linesOf(section).some((item) => likeness(item.text, text) >= 0.9));
}

/** The rule a new one looks like, so the owner can change that one instead of adding a near-duplicate. */
export function similarRule(content: string, text: string): { n: number; text: string; path: string } | null {
  let best: { n: number; text: string; path: string } | null = null;
  let score = 0.5;
  for (const section of sectionsOf(content)) {
    for (const item of section.items) {
      if (item.n === null) continue;
      const s = likeness(item.text, text);
      if (s >= score) {
        best = { n: item.n, text: item.text, path: section.path };
        score = s;
      }
    }
  }
  return best;
}

// ---- a file's rules --------------------------------------------------------------------------------

/** The heading of the section that holds a file's rules. */
export function rulesSectionTitle(path: string, lang: Lang = "it"): string {
  return LAYOUTS[lang].headings[isContext(path) ? "globalRules" : "projectRules"];
}

/** The section a file's rules are in and the groups under it, in order; empty when it has none. */
function rulesSections(content: string, path: string): Section[] {
  const sections = sectionsOf(content);
  const start = sections.findIndex((s) => s.depth === 2 && isRulesSectionOf(path, s.title));
  if (start < 0) return [];
  const next = sections.findIndex((s, i) => i > start && s.depth <= 2);
  return sections.slice(start, next < 0 ? undefined : next);
}

// ---- changing one line ------------------------------------------------------------------------------

/** The content without the blank space at its end, with its lines changed by `edit`, then one final line break. */
const editBody = (content: string, edit: (lines: string[]) => void) => `${editLines(content.replace(/\s+$/, ""), edit)}${eolOf(content)}`;

/** A line as the item after `previous`: the same bullet or the next number, and a checkbox after a task. */
function itemAfter(previous: string, line: string): string {
  const [, marker = "- ", text = ""] = MARKER.exec(previous) ?? [];
  const next = marker.replace(/\d+/, (n) => String(Number(n) + 1));
  return `${next}${CHECKBOX.test(text) && !CHECKBOX.test(unmarked(line)) ? "[ ] " : ""}${unmarked(line)}`;
}

/**
 * Adds a line to a section: at the end of its list, or as a row of its table when it has no list. The
 * first line of a list that is still the template's takes the place of its "…".
 */
function insertInto(content: string, section: Section, line: string): string {
  const last = section.items[section.items.length - 1];
  if (last && section.items.length === 1 && isPlaceholder(last.text)) return replaceItem(content, last, line);
  const row = section.rows[section.rows.length - 1];
  return editBody(content, (lines) => {
    if (last) lines.splice(last.end, 0, itemAfter(lines[last.start]!, line));
    else if (row) lines.splice(row.end, 0, tableRow(line, lines[row.start]!));
    else {
      // Neither yet: after the section's last line with text.
      let at = Math.min(section.end, lines.length) - 1;
      while (at > section.line && !lines[at]!.trim()) at--;
      const after = lines[at + 1];
      lines.splice(at + 1, 0, "", `- ${unmarked(line)}`, ...(after?.trim() ? [""] : []));
    }
  });
}

/** Adds a rule at the end of the file's rules: in their last group that has some. Creates the section if needed. */
export function insertRule(content: string, path: string, rule: string, lang: Lang = "it"): string {
  const sections = rulesSections(content, path);
  const section = sections.findLast((s) => s.items.length) ?? sections[0];
  if (section) return insertInto(content, section, rule);
  const eol = eolOf(content);
  const before = content.trim() ? `${content.trimEnd()}${eol}${eol}` : "";
  return `${before}## ${rulesSectionTitle(path, lang)}${eol}${eol}- ${unmarked(rule)}${eol}`;
}

/** Adds a line to the named section; without a section (or not found), as insertRule does. */
export function insertLine(content: string, path: string, line: string, group: string | null, lang: Lang = "it"): string {
  const section = group ? sectionByName(sectionsOf(content), group) : null;
  return section ? insertInto(content, section, line) : insertRule(content, path, line, lang);
}

/** Puts a new text in place of an item's own, keeping its marker, its checkbox and what is under it; a table row stays a row. */
export function replaceItem(content: string, item: Item, line: string): string {
  return editLines(content, (lines) => {
    const current = lines[item.start] ?? "";
    const [, marker = "- ", text = ""] = MARKER.exec(current) ?? [];
    const box = CHECKBOX.test(unmarked(line)) ? "" : (CHECKBOX.exec(text)?.[0] ?? "");
    lines.splice(item.start, item.textEnd - item.start, TABLE_ROW.test(current) ? tableRow(line, current, true) : `${marker}${box}${unmarked(line)}`);
  });
}

/** The lines with text that are under an item (a nested list, code): they go away with it. */
export const under = (content: string, { textEnd, end }: Item): string[] => splitLines(content).slice(textEnd, end).filter((line) => line.trim());
export const linesUnder = (content: string, item: Item): number => under(content, item).length;

/** Takes an item away with what is under it, without leaving two blank lines in its place. */
export function removeItem(content: string, item: Item): string {
  return editLines(content, (lines) => {
    lines.splice(item.start, item.end - item.start);
    if (item.start > 0 && item.start < lines.length && !lines[item.start - 1]!.trim() && !lines[item.start]!.trim()) lines.splice(item.start, 1);
  });
}

// ---- tasks: a project's next steps -------------------------------------------------------------------

/** Its text may start on the line below. */
const TASK = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\](?:\s+|$))(.*)$/;
/** The quotes ("> ") and the other markers a task's own marker may come after on its line. */
const BEFORE_TASK = /^\s*(?:>\s*|(?:[-*+]|\d+[.)])\s+(?!\s*\[[ xX]\](?:\s|$)))*/;

/** The task on a line, in a quote too: its text, and what is before and after its mark. */
function taskOn(line: string): { before: string; after: string; text: string } | null {
  const [outside] = BEFORE_TASK.exec(line)!;
  const task = TASK.exec(line.slice(outside.length));
  return task && { before: outside + task[1]!, after: task[3]! + task[4]!, text: task[4]! };
}

/** A step to do: its 0-based line and its plain text. */
export interface OpenStep {
  line: number;
  text: string;
  /** Another task of the note has the same text: only the line says which one it is. */
  twin?: true;
}

/** The unticked tasks of a note's "Next steps" section and those under it. */
export function openSteps(content: string): OpenStep[] {
  const sections = sectionsOf(content);
  const start = sections.findIndex((s) => (s.depth === 2 || s.depth === 3) && isNextStepsHeading(s.title));
  if (start < 0) return [];
  const end = sections.find((s, i) => i > start && s.depth <= sections[start]!.depth)?.line ?? Number.POSITIVE_INFINITY;
  const steps: OpenStep[] = [];
  const names = taskNames(content);
  const inCode = codeFence();
  splitLines(content).forEach((raw, line) => {
    const task = inCode(raw) || line <= sections[start]!.line || line >= end ? null : TASK.exec(raw);
    if (task?.[2] === " " && task[4]) steps.push({ line, text: plainText(task[4]!), ...(!names.get(line) && { twin: true }) });
  });
  return steps;
}

/** What each task of a note can be known by when its lines have moved, by its 0-based line: its plain text, or nothing when another task has the same. */
export function taskNames(content: string): Map<number, string> {
  const inCode = codeFence();
  const names = new Map<number, string>();
  const first = new Map<string, number>();
  splitLines(content).forEach((raw, line) => {
    const task = inCode(raw) ? null : taskOn(raw);
    if (!task) return;
    const text = plainText(task.text);
    const twin = first.get(text);
    if (twin === undefined) first.set(text, line);
    else names.set(twin, "");
    names.set(line, twin === undefined ? text : "");
  });
  return names;
}

/** The note with the task on a line ticked or unticked, and the task's text; null when no task is there. */
export function tickTask(content: string, line: number, done: boolean): { content: string; task: string } | null {
  const task = taskOn(splitLines(content)[line] ?? "");
  if (!task) return null;
  const next = editLines(content, (lines) => {
    lines[line] = `${task.before}${done ? "x" : " "}${task.after}`;
  });
  return { content: next, task: task.text };
}

/** The note with no task ticked: the same for two versions that differ only in what is done. */
export const unticked = (content: string): string =>
  editLines(content, (lines) => {
    lines.forEach((line, i) => {
      const task = taskOn(line);
      if (task) lines[i] = `${task.before} ${task.after}`;
    });
  });
