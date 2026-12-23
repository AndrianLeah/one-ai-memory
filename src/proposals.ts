/**
 * Rule proposals: assistants append them to the proposals file (memory_append adds a
 * "### <date> · <connection>" heading), the owner approves or discards them from the web
 * interface. A proposal adds a line (into a chosen section, by default the file's rules),
 * changes one ("Replaces:") or removes one ("Remove:"), in context.md or any other note.
 * Both decisions remove the entry, and the commit subject records it ("Proposal approved: …",
 * "Proposta scartata: …", with the reason in the body) so the history keeps count.
 */

import { sha256Hex } from "./bytes.ts";
import { MESSAGES, t } from "./i18n.ts";
import { normalizePath } from "./guard.ts";
import { CONTEXT_FILE, type Field, type Lang } from "./layouts.ts";
import { plainLine, ruleWithScope, unmarked } from "./sections.ts";
import { composed, eolOf, escapeRegex, oneLine, splitLines, withoutMarker } from "./text.ts";
import { fieldOf, isProposals } from "./vocabulary.ts";

// ---- decisions, as commits record them ----------------------------------------------------------

export type Decision = "approved" | "discarded";

const DECISION_KEYS = { approved: "proposalApproved", discarded: "proposalDiscarded" } as const;

/** The commit subject that records a decision, in the memory's language: decisionOf reads it back. */
export const decisionSubject = (lang: Lang, decision: Decision, rule: string): string => `${t(lang, DECISION_KEYS[decision])}: ${oneLine(rule, 80)}`;

/** How the subjects of decisions start, in every language the app writes them in. */
const DECISIONS = Object.values(MESSAGES).flatMap((messages) =>
  (["approved", "discarded"] as const).map((decision) => [decision, `${messages[DECISION_KEYS[decision]]}: `] as const),
);

export function decisionOf(subject: string): { decision: Decision; rule: string } | null {
  for (const [decision, prefix] of DECISIONS) {
    if (subject.startsWith(prefix)) return { decision, rule: subject.slice(prefix.length) };
  }
  return null;
}

/** The reason the owner gave when discarding: a "Reason: …" line in the decision's commit. */
export const REASON_TRAILER = "Reason: ";

export function reasonOf(message: string): string | null {
  const line = splitLines(message)
    .slice(1)
    .find((l) => l.startsWith(REASON_TRAILER));
  return line?.slice(REASON_TRAILER.length).trim() || null;
}

// ---- the proposals file --------------------------------------------------------------------------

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

/** An entry, and the lines [start, end) of the file it takes. */
interface Entry {
  start: number;
  end: number;
  proposal: Proposal;
}

/** A field line: "- Rule: …", "**Regola**: …", "- ルール：…"; its text may start on the next line. */
const FIELD = /^\s*(?:[-*+]\s+)?(?:\*\*|__)?([\p{L}\p{M} ]{1,24}?)(?:\*\*|__)?\s*[:：](?:\*\*|__)?\s*(.*?)\s*$/u;

/** A value without the one pair of marks around all of it: "Run `npm test`" keeps its own. */
function unquote(value: string): string {
  const inner = /^(?:`([^`]+)`|"([^"]+)"|'([^']+)'|“([^“”]+)”|«([^«»]+)»|„([^„“]+)“|「([^「」]+)」)$/.exec(value.trim());
  return (inner?.slice(1).find((text) => text !== undefined) ?? value).trim();
}

const isDate = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text.trim());
/** Fields that hold a line of a note, as opposed to a file, a heading or a reason. */
const isLine = (field: Field) => field === "rule" || field === "replaces" || field === "remove";

/** Splits the proposals file into its entries: each starts with a "### " heading. */
async function entries(content: string): Promise<Entry[]> {
  const lines = splitLines(content);
  const found: Entry[] = [];
  for (let start = 0; start < lines.length; start++) {
    if (!/^###\s/.test(lines[start]!)) continue;
    // An entry ends at the next "### " entry or at a higher-level heading.
    let end = start + 1;
    while (end < lines.length && !/^#{1,3}\s/.test(lines[end]!)) end++;
    found.push({ start, end, proposal: await proposalOf(lines.slice(start, end)) });
    start = end - 1;
  }
  return found;
}

/** The fields an entry's lines give, the ones it repeats or leaves empty, and its first line that is none. */
function fieldsOf(lines: string[]): { fields: Partial<Record<Field, string>>; repeated: Field[]; empty: Field[]; plain: string | null } {
  const written = new Map<Field, string>();
  const repeated: Field[] = [];
  let plain: string | null = null;
  let current: Field | null = null;
  for (const line of lines) {
    const match = FIELD.exec(line);
    const field = match && fieldOf(match[1]!);
    if (field) {
      current = written.has(field) ? null : field;
      if (current) written.set(field, match[2]!);
      else repeated.push(field);
    } else if (current && !written.get(current)) {
      written.set(current, withoutMarker(line).trim()); // "- Rule:", with its text under it
    } else if (current && /^\s+\S/.test(line) && withoutMarker(line) === line) {
      written.set(current, `${written.get(current)} ${line.trim()}`); // a long value goes on, indented, on the next line
    } else {
      current = null;
      plain ||= withoutMarker(line).trim() || null;
    }
  }
  const fields: Partial<Record<Field, string>> = {};
  const empty: Field[] = [];
  for (const [field, text] of written) {
    const value = isLine(field) ? plainLine(unquote(text)) : unquote(text);
    if (value) fields[field] = value;
    else empty.push(field);
  }
  return { fields, repeated, empty, plain };
}

async function proposalOf(lines: string[]): Promise<Proposal> {
  const heading = lines[0]!.replace(/^###\s+/, "").trim();
  const parts = heading.split(" · ");
  const at = parts.findIndex(isDate);
  const [date = "", ...who] = at > 0 ? parts.slice(at) : parts;
  const bodyLines = lines.slice(1);
  const { fields, plain } = fieldsOf(bodyLines);
  const kind: ProposalKind = fields.remove ? "remove" : fields.replaces ? "change" : "add";
  return {
    id: (await sha256Hex(lines.join("\n").trim())).slice(0, 16),
    date: who.length ? date.trim() : "",
    author: who.length ? who.join(" · ").trim() : heading,
    kind,
    rule: kind === "remove" ? fields.remove! : (fields.rule ?? plain ?? ""),
    replaces: fields.remove ?? fields.replaces ?? null,
    target: fields.target ?? null,
    group: fields.group ?? null,
    when: kind === "remove" ? null : (fields.when ?? null),
    why: fields.why ?? null,
    body: bodyLines.join("\n").trim(),
  };
}

export async function parseProposals(content: string): Promise<Proposal[]> {
  return (await entries(content)).map((entry) => entry.proposal);
}

/**
 * Why the owner could not decide on an entry as an assistant wrote it, or null when it reads as one
 * proposal: without a heading of its own it would change the one above, and of two rules one is lost.
 */
export async function unreadable(block: string): Promise<string | null> {
  const [heading = "", ...body] = splitLines(block);
  if (!/^###\s/.test(heading)) return "an entry on this file needs its own heading (leave dated unset).";
  if (body.some((line) => /^#{1,3}\s/.test(line))) return "an entry's text can't hold a heading (#, ## or ###): the title goes in the title field.";
  const { fields, repeated, empty, plain } = fieldsOf(body);
  if (repeated.some(isLine)) return "it names more than one rule, and only the first would be read. Send one entry per change.";
  if (empty.some(isLine)) return "one of its lines has no text after the colon: write the whole line there.";
  if (!fields.remove && !fields.rule && !plain) return "there is no rule in it.";
  return null;
}

/** The proposals file without the entry, or null when the entry is no longer there. */
export async function removeProposal(content: string, id: string): Promise<{ content: string; proposal: Proposal } | null> {
  const entry = (await entries(content)).find((e) => e.proposal.id === id);
  if (!entry) return null;
  const eol = eolOf(content);
  const lines = splitLines(content);
  const before = lines.slice(0, entry.start).join(eol).trimEnd();
  const after = lines.slice(entry.end).join(eol).trimStart();
  return { content: after ? `${before}${eol}${eol}${after}` : `${before}${eol}`, proposal: entry.proposal };
}

/**
 * Where a proposal goes: the first note it names, or else the global rules (`named` false); never the
 * proposals file. A name can hold spaces and parentheses, so the memory's own notes and folders tell
 * where it starts, and the longest of those that start there is the one.
 */
export function proposalTarget(raw: string | null | undefined, paths: Iterable<string>): { path: string; named: boolean } {
  const text = composed(raw ?? "");
  const notes = [...paths];
  const before = "(?<![\\p{L}\\p{N}_./-])";
  const after = "(?![a-z0-9])"; // Japanese and Korean go on right after a name: "context.mdに"
  const folders = new Set(notes.flatMap((path) => (path.includes("/") ? [path.slice(0, path.lastIndexOf("/") + 1)] : [])));
  const matches = (pattern: string, path?: string) => [...text.matchAll(new RegExp(pattern, "giu"))].map((match) => ({ at: match.index, path: path ?? match[0] }));
  const found = [
    ...notes.flatMap((path) => matches(`${before}${escapeRegex(composed(path))}${after}`, path)),
    ...[...folders].flatMap((folder) => matches(`${before}${escapeRegex(composed(folder))}[^\`"]*?\\.md${after}`)),
    ...matches(`[\\p{L}\\p{N}_./-]+\\.md${after}`),
  ]
    .filter(({ path }) => !isProposals(path))
    .sort((a, b) => a.at - b.at || b.path.length - a.path.length);
  for (const { path } of found) {
    if (notes.includes(path)) return { path, named: true };
    try {
      return { path: normalizePath(path), named: true };
    } catch {
      // not a name a note can have: the next one, if any
    }
  }
  return { path: CONTEXT_FILE, named: false };
}

// ---- a rule line -------------------------------------------------------------------------------------

/** A proposal's line, in the memory's language: a rule with its scope, or outside the rules (a project list, next steps) the text alone, as written. */
export function formatRule(proposal: Pick<Proposal, "rule" | "when" | "why">, lang: Lang = "it", rules = true): string {
  return rules ? ruleWithScope(proposal, lang) : unmarked(proposal.rule);
}
