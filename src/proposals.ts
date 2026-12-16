/**
 * Rule proposals: assistants append them to proposte.md (memory_append adds a
 * "### <date> · <connection>" heading), the owner approves or discards them
 * from the web interface. A proposal adds a line (into a chosen section, by
 * default the file's rules), changes one ("Replaces:") or removes one
 * ("Remove:"), in context.md or any other note. Both decisions remove the
 * entry, and the commit subject records it ("Proposta approvata: …",
 * "Proposta scartata: …", with the reason in the body) so the history keeps count.
 */

import { type Field, type Lang, LAYOUTS } from "./layouts.ts";
import { fold, stripMarkup } from "./search.ts";
import { CONTEXT_FILE } from "./tools.ts";

/** Commit subjects that record a decision, in every language the app writes them in. */
const DECISIONS: ReadonlyArray<readonly ["approved" | "discarded", string]> = [
  ["approved", "Proposta approvata: "],
  ["approved", "Proposal approved: "],
  ["discarded", "Proposta scartata: "],
  ["discarded", "Proposal discarded: "],
];

/** The reason the owner gave when discarding: a "Reason: …" line in the decision's commit. */
export const REASON_TRAILER = "Reason: ";

export function reasonOf(message: string): string | null {
  const line = message
    .split("\n")
    .slice(1)
    .find((l) => l.startsWith(REASON_TRAILER));
  return line?.slice(REASON_TRAILER.length).trim() || null;
}

export function decisionOf(subject: string): { decision: "approved" | "discarded"; rule: string } | null {
  for (const [decision, prefix] of DECISIONS) {
    if (subject.startsWith(prefix)) return { decision, rule: subject.slice(prefix.length) };
  }
  return null;
}

/** add: a new line; change: a line replaced by another; remove: a line taken away. */
export type ProposalKind = "add" | "change" | "remove";

export interface Proposal {
  /** Hash of the entry's text: stable while the entry is unchanged. */
  id: string;
  date: string;
  author: string;
  kind: ProposalKind;
  /** The new line (add, change), or the line to take away (remove). */
  rule: string;
  /** change and remove: the current line, as the assistant copied it. */
  replaces: string | null;
  /** The file the rule belongs in, when the proposal says so. */
  target: string | null;
  /** The heading the new line goes under, when the proposal says so ("Answers"). */
  group: string | null;
  when: string | null;
  why: string | null;
  /** The entry as written, without its heading. */
  body: string;
}

interface Entry extends Proposal {
  start: number;
  end: number;
}

const LANGUAGES = Object.values(LAYOUTS);
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Words as one alternation, longest first, for a case-insensitive Unicode regex. */
const anyOf = (words: Iterable<string>) => [...new Set(words)].sort((a, b) => b.length - a.length).map(escapeRegex).join("|");

/** A field line: "- Rule: …", "**Regola**: …", "- ルール：…". */
const FIELD = /^\s*(?:[-*+]\s+)?(?:\*\*|__)?([\p{L}\p{M} ]{1,24}?)(?:\*\*|__)?\s*[:：](?:\*\*|__)?\s*(.+?)\s*$/u;
/** Every language's labels, and the other words assistants use for them, in lower case. */
const KEYS: Record<string, Field> = Object.fromEntries(
  LANGUAGES.flatMap((layout) => [
    ...Object.entries(layout.labels).map(([field, label]) => [label.toLowerCase(), field as Field] as const),
    ...Object.entries(layout.aliases),
  ]),
);

async function hash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest).slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const unquote = (value: string) => value.replace(/^[`"'“«]+|[`"'”»]+$/g, "").trim();

/** A line without the list markers it was copied with ("- ", "1. "): the note adds its own. */
const unmarked = (text: string) => text.trim().replace(/^(?:(?:[-*+]|\d+\.)\s+)+/, "");

/** A line as a list item's text: no list marker, and a table row's cells joined ("| a | b |" → "a · b"). */
export function plainLine(text: string): string {
  const line = unmarked(text);
  if (!/^\|.*\|$/.test(line)) return line;
  return line
    .slice(1, -1)
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim())
    .filter(Boolean)
    .join(" · ");
}

/** Splits proposte.md into its entries (each starts with a "### " heading). */
async function entries(content: string): Promise<Entry[]> {
  const lines = content.split("\n");
  const found: Entry[] = [];
  let offset = 0;
  const starts: Array<{ line: number; offset: number }> = [];
  lines.forEach((line, i) => {
    if (/^###\s/.test(line)) starts.push({ line: i, offset });
    offset += line.length + 1;
  });
  for (let k = 0; k < starts.length; k++) {
    const { line, offset: start } = starts[k]!;
    // An entry ends at the next "### " entry or at a higher-level heading.
    let endLine = lines.length;
    for (let i = line + 1; i < lines.length; i++) {
      if (/^#{1,3}\s/.test(lines[i]!)) {
        endLine = i;
        break;
      }
    }
    const end = Math.min(
      content.length,
      lines.slice(0, endLine).reduce((n, l) => n + l.length + 1, 0),
    );
    const heading = lines[line]!.replace(/^###\s+/, "").trim();
    const parts = heading.split(" · ");
    const at = parts.findIndex((p) => /^\d{4}-\d{2}-\d{2}$/.test(p.trim()));
    const [date = "", ...who] = at > 0 ? parts.slice(at) : parts;
    const bodyLines = lines.slice(line + 1, endLine);
    const fields: Partial<Record<Field, string>> = {};
    for (const bodyLine of bodyLines) {
      const match = FIELD.exec(bodyLine);
      const key = match && KEYS[match[1]!.trim().toLowerCase()];
      if (key && !fields[key]) fields[key] = key === "rule" || key === "replaces" || key === "remove" ? plainLine(unquote(match[2]!)) : unquote(match[2]!);
    }
    const body = bodyLines.join("\n").trim();
    const firstLine = body.split("\n").map((l) => l.replace(/^\s*(?:[-*+]|\d+\.)\s+/, "").trim()).find(Boolean) ?? "";
    const kind: ProposalKind = fields.remove ? "remove" : fields.replaces ? "change" : "add";
    found.push({
      id: await hash(content.slice(start, end).trim()),
      date: who.length ? date.trim() : "",
      author: who.length ? who.join(" · ").trim() : heading,
      kind,
      rule: kind === "remove" ? fields.remove! : (fields.rule ?? firstLine),
      replaces: fields.remove ?? fields.replaces ?? null,
      target: fields.target ?? null,
      group: fields.group ?? null,
      when: kind === "remove" ? null : (fields.when ?? null),
      why: fields.why ?? null,
      body,
      start,
      end,
    });
  }
  return found;
}

export async function parseProposals(content: string): Promise<Proposal[]> {
  return (await entries(content)).map(({ start: _s, end: _e, ...proposal }) => proposal);
}

/** proposte.md without the entry, or null when the entry is no longer there. */
export async function removeProposal(content: string, id: string): Promise<{ content: string; proposal: Proposal } | null> {
  const entry = (await entries(content)).find((e) => e.id === id);
  if (!entry) return null;
  const before = content.slice(0, entry.start).replace(/\s+$/, "");
  const after = content.slice(entry.end).replace(/^\s+/, "");
  const next = after ? `${before}\n\n${after}` : `${before}\n`;
  const { start: _s, end: _e, ...proposal } = entry;
  return { content: next, proposal };
}

const sentence = (text: string, period: string) => (/[.!?…。！？]$/.test(text) ? text : `${text}${period}`);

/**
 * One rule line, in the format of context.md and in the memory's language: "What to do. When: … Why: …"
 * ("Cosa fare. Quando: … Perché: …", "…。適用条件：…。理由：…。").
 * Outside the rules (a project list, next steps) the line is the text alone, as written.
 */
export function formatRule(proposal: Pick<Proposal, "rule" | "when" | "why">, lang: Lang = "it", rules = true): string {
  if (!rules) return unmarked(proposal.rule);
  const { labels, colon, period, space } = LAYOUTS[lang];
  let line = sentence(unmarked(proposal.rule), period);
  if (proposal.when) line += `${space}${labels.when}${colon}${sentence(proposal.when.trim(), period)}`;
  if (proposal.why) line += `${space}${labels.why}${colon}${sentence(proposal.why.trim(), period)}`;
  return line;
}

/** The heading of the section that holds a file's rules. */
export function rulesSectionTitle(path: string, lang: Lang = "it"): string {
  return LAYOUTS[lang].headings[path.toLowerCase() === CONTEXT_FILE ? "globalRules" : "projectRules"];
}

/** The section of the rules, in any language: "## Global rules", "## Regole del progetto", "## Rules"… */
const GLOBAL_RULES = new RegExp(`^##\\s+(?:${anyOf(LANGUAGES.map((l) => l.headings.globalRules))})(?![\\p{L}\\p{N}])`, "iu");
const PROJECT_RULES = new RegExp(
  `^##\\s+(?:${anyOf(LANGUAGES.flatMap((l) => [l.headings.projectRules, l.rulesWord]))})(?![\\p{L}\\p{N}])`,
  "iu",
);

function findSection(lines: string[], path: string): { start: number; end: number } | null {
  const wanted = path.toLowerCase() === CONTEXT_FILE ? GLOBAL_RULES : PROJECT_RULES;
  const start = lines.findIndex((line) => wanted.test(line));
  if (start < 0) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^#{1,2}\s/.test(lines[i]!)) {
      end = i;
      break;
    }
  }
  return { start, end };
}

const LIST_ITEM = /^\s*(?:[-*+]|\d+\.)\s+/;

/** The rules (list items) currently in a file's rules section. */
export function rulesOf(content: string, path: string): string[] {
  const lines = content.split("\n");
  const section = findSection(lines, path);
  if (!section) return [];
  return lines
    .slice(section.start + 1, section.end)
    .filter((line) => LIST_ITEM.test(line))
    .map((line) => line.replace(LIST_ITEM, "").trim())
    .filter((rule) => rule && !/^…/.test(rule));
}

/** Adds a rule at the end of the file's rules section, creating the section if needed. */
export function insertRule(content: string, path: string, rule: string, lang: Lang = "it"): string {
  const item = `- ${unmarked(rule)}`;
  const lines = content.replace(/\s+$/, "").split("\n");
  const section = findSection(lines, path);
  if (!section) {
    const prefix = content.trim() ? `${content.replace(/\s+$/, "")}\n\n` : "";
    return `${prefix}## ${rulesSectionTitle(path, lang)}\n\n${item}\n`;
  }
  let at = -1;
  for (let i = section.end - 1; i > section.start; i--) {
    if (LIST_ITEM.test(lines[i]!)) {
      at = i + 1;
      break;
    }
  }
  if (at < 0) {
    // No list yet: after the section's last non-empty line.
    let last = section.end - 1;
    while (last > section.start && !lines[last]!.trim()) last--;
    lines.splice(last + 1, 0, "", item);
  } else {
    lines.splice(at, 0, item);
  }
  return `${lines.join("\n")}\n`;
}

// ---- a note's sections and lines: where a proposal lands ----------------------------------

/** A heading that introduces rules, as the interface shows them: "Global rules", "Regole del progetto"… */
const RULES_WORDS = anyOf(LANGUAGES.map((l) => l.rulesWord));
const RULES_HEADING = new RegExp(`^(?:${RULES_WORDS})(?![\\p{L}\\p{N}])|(?:${RULES_WORDS})$`, "iu");
const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const MARKER = /^((?:[-*+]|\d+\.)\s+)(.*)$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_RULE = /^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/;

/** A line as a table row like `like` (its indent): "a · b" or "| a | b |" → "| a | b |". */
function tableRow(line: string, like: string): string {
  const cells = plainLine(line)
    .split(" · ")
    .map((cell) => cell.trim().replace(/(?<!\\)\|/g, "\\|"));
  return `${/^\s*/.exec(like)![0]}| ${cells.join(" | ")} |`;
}

/** One top-level list item: lines [start, end) of the note, and its text without the marker. */
export interface Item {
  start: number;
  end: number;
  text: string;
  /** Its number among the rules, as the note shows it (across their groups); null outside the rules. */
  n: number | null;
}

/** A heading, with the list items and table rows of its own (up to the next heading). */
export interface Section {
  /** "Global rules › Answers": the headings above it, without the note's title (#). */
  path: string;
  depth: number;
  line: number;
  /** The line of the next heading, or the end of the note. */
  end: number;
  /** Under a rules heading, or one itself. */
  rules: boolean;
  items: Item[];
  /** The body rows of its tables (not the header), as items with their cells joined: "a · b". Never rules. */
  rows: Item[];
}

export function sectionsOf(content: string): Section[] {
  const lines = content.split("\n");
  const sections: Section[] = [];
  const stack: Array<{ depth: number; title: string }> = [];
  let rulesDepth = 0;
  let n = 0;
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (/^\s*(?:```|~~~)/.test(line)) {
      fence = !fence;
      continue;
    }
    if (fence) continue;
    const heading = HEADING.exec(line);
    if (heading) {
      const depth = heading[1]!.length;
      const title = stripMarkup(heading[2]!).trim();
      while (stack.length && stack[stack.length - 1]!.depth >= depth) stack.pop();
      stack.push({ depth, title });
      if (depth <= 3 && RULES_HEADING.test(title) && (!rulesDepth || depth <= rulesDepth)) {
        rulesDepth = depth;
        n = 0;
      } else if (depth <= rulesDepth) {
        rulesDepth = 0;
      }
      const previous = sections[sections.length - 1];
      if (previous) previous.end = i;
      const above = stack.filter((h) => h.depth > 1);
      sections.push({
        path: (above.length ? above : stack).map((h) => h.title).join(" › "),
        depth,
        line: i,
        end: lines.length,
        rules: rulesDepth > 0,
        items: [],
        rows: [],
      });
      continue;
    }
    const section = sections[sections.length - 1];
    if (section && TABLE_ROW.test(line)) {
      // Not the |---| line, nor the header above it.
      if (!TABLE_RULE.test(line) && !TABLE_RULE.test(lines[i + 1] ?? "")) section.rows.push({ start: i, end: i + 1, text: plainLine(line), n: null });
      continue;
    }
    const item = MARKER.exec(line);
    if (!section || !item) continue;
    // The item goes on over indented lines (a wrapped line, a nested list) and lazy continuations.
    let end = i + 1;
    while (end < lines.length && lines[end]!.trim() && !HEADING.test(lines[end]!) && !MARKER.test(lines[end]!)) end++;
    section.items.push({ start: i, end, text: item[2]!.trim(), n: section.rules ? ++n : null });
    i = end - 1;
  }
  return sections;
}

const plainText = (text: string) =>
  fold(text.replace(/[*_`"“”«»]/g, ""))
    .replace(/\s+/g, " ")
    .replace(/[\s.;:,!?…]+$/, "")
    .trim();
/** The rule without its "When: … Why: …". */
const WHEN_WHY = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${anyOf(
    LANGUAGES.flatMap((l) => [l.labels.when, l.labels.why, ...Object.keys(l.aliases).filter((word) => ["when", "why"].includes(l.aliases[word]!))]),
  )})\\s*[:：]`,
  "iu",
);
const core = (text: string) => plainText(text.split(WHEN_WHY)[0] ?? text);
const words = (text: string) => new Set(core(text).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3));

/** How much two lines say the same thing: 1 the same words, 0 none in common. */
function likeness(a: string, b: string): number {
  const [pa, pb] = [plainText(a), plainText(b)];
  if (pa === pb || core(a) === core(b)) return 1;
  if (Math.min(pa.length, pb.length) >= 12 && (pa.startsWith(pb) || pb.startsWith(pa))) return 0.9;
  const [wa, wb] = [words(a), words(b)];
  const shared = [...wa].filter((w) => wb.has(w)).length;
  return shared / (new Set([...wa, ...wb]).size || 1);
}

/** A section's list items and table rows, in the note's order. */
export const linesOf = (section: Section): Item[] => [...section.items, ...section.rows].sort((a, b) => a.start - b.start);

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

const samePath = (a: string, b: string) => fold(a).replace(/\s+/g, " ").trim() === fold(b).replace(/\s+/g, " ").trim();

/** A section by its path ("Global rules › Answers") or by its own title ("Answers"). */
export function sectionByName(sections: Section[], name: string): Section | null {
  return sections.find((s) => samePath(s.path, name)) ?? sections.find((s) => samePath(s.path.split(" › ").pop() ?? "", name)) ?? null;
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
    .map((s) => ({ path: s.path, rules: s.rules, items: linesOf(s).map(({ n, text }) => ({ n, text })) }));
}

/**
 * Adds a line at the end of the named section's list, or as a row of its table when it has no list;
 * without a section (or not found), as insertRule does.
 */
export function insertLine(content: string, path: string, line: string, group: string | null, lang: Lang = "it"): string {
  const section = group ? sectionByName(sectionsOf(content), group) : null;
  if (!section) return insertRule(content, path, line, lang);
  const lines = content.replace(/\s+$/, "").split("\n");
  const item = `- ${unmarked(line)}`;
  const last = section.items[section.items.length - 1];
  const row = section.rows[section.rows.length - 1];
  if (last) {
    lines.splice(last.end, 0, item);
  } else if (row) {
    lines.splice(row.end, 0, tableRow(line, lines[row.start]!));
  } else {
    let at = Math.min(section.end, lines.length) - 1;
    while (at > section.line && !lines[at]!.trim()) at--;
    const after = lines[at + 1];
    lines.splice(at + 1, 0, "", item, ...(after !== undefined && after.trim() ? [""] : []));
  }
  return `${lines.join("\n")}\n`;
}

/** Puts a new text in place of an item, keeping its list marker; a table row stays a row. */
export function replaceItem(content: string, item: Item, line: string): string {
  const lines = content.split("\n");
  const current = lines[item.start] ?? "";
  const marker = MARKER.exec(current)?.[1] ?? "- ";
  lines.splice(item.start, item.end - item.start, TABLE_ROW.test(current) ? tableRow(line, current) : `${marker}${unmarked(line)}`);
  return lines.join("\n");
}

/** Takes an item away, without leaving two blank lines in its place. */
export function removeItem(content: string, item: Item): string {
  const lines = content.split("\n");
  lines.splice(item.start, item.end - item.start);
  if (item.start > 0 && item.start < lines.length && !lines[item.start - 1]!.trim() && !lines[item.start]!.trim()) lines.splice(item.start, 1);
  return lines.join("\n");
}
