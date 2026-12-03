/**
 * Rule proposals: assistants append them to proposte.md (memory_append adds a
 * "### <date> · <connection>" heading), the owner approves or discards them
 * from the web interface. Approving moves the rule into its file's rules
 * section; both decisions remove the entry, and the commit subject records it
 * ("Proposta approvata: …", "Proposta scartata: …") so the history keeps count.
 */

import type { Lang } from "./config.ts";
import { CONTEXT_FILE } from "./tools.ts";

/** Commit subjects that record a decision, in every language the app writes them in. */
const DECISIONS: ReadonlyArray<readonly ["approved" | "discarded", string]> = [
  ["approved", "Proposta approvata: "],
  ["approved", "Proposal approved: "],
  ["discarded", "Proposta scartata: "],
  ["discarded", "Proposal discarded: "],
];

export function decisionOf(subject: string): { decision: "approved" | "discarded"; rule: string } | null {
  for (const [decision, prefix] of DECISIONS) {
    if (subject.startsWith(prefix)) return { decision, rule: subject.slice(prefix.length) };
  }
  return null;
}

export interface Proposal {
  /** Hash of the entry's text: stable while the entry is unchanged. */
  id: string;
  date: string;
  author: string;
  rule: string;
  /** The file the rule belongs in, when the proposal says so. */
  target: string | null;
  when: string | null;
  why: string | null;
  /** The entry as written, without its heading. */
  body: string;
}

interface Entry extends Proposal {
  start: number;
  end: number;
}

const FIELD = /^\s*(?:[-*+]\s+)?(?:\*\*|__)?([\p{L} ]{3,24}?)(?:\*\*|__)?\s*:(?:\*\*|__)?\s*(.+?)\s*$/u;
const KEYS: Record<string, "rule" | "target" | "when" | "why"> = {
  regola: "rule",
  rule: "rule",
  dove: "target",
  file: "target",
  where: "target",
  target: "target",
  quando: "when",
  "quando si applica": "when",
  when: "when",
  "perché": "why",
  "perche": "why",
  why: "why",
};

async function hash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest).slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const unquote = (value: string) => value.replace(/^[`"'“«]+|[`"'”»]+$/g, "").trim();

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
    const [date = "", ...who] = heading.split(" · ");
    const bodyLines = lines.slice(line + 1, endLine);
    const fields: Partial<Record<"rule" | "target" | "when" | "why", string>> = {};
    for (const bodyLine of bodyLines) {
      const match = FIELD.exec(bodyLine);
      const key = match && KEYS[match[1]!.trim().toLowerCase()];
      if (key && !fields[key]) fields[key] = unquote(match[2]!);
    }
    const body = bodyLines.join("\n").trim();
    const firstLine = body.split("\n").map((l) => l.replace(/^\s*(?:[-*+]|\d+\.)\s+/, "").trim()).find(Boolean) ?? "";
    found.push({
      id: await hash(content.slice(start, end).trim()),
      date: who.length ? date.trim() : "",
      author: who.length ? who.join(" · ").trim() : heading,
      rule: fields.rule ?? firstLine,
      target: fields.target ?? null,
      when: fields.when ?? null,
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

const sentence = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);

/** One rule line, in the format of context.md: "What to do. Quando: … Perché: …" (or When / Why). */
export function formatRule(proposal: Pick<Proposal, "rule" | "when" | "why">, lang: Lang = "it"): string {
  const [when, why] = lang === "en" ? ["When", "Why"] : ["Quando", "Perché"];
  let line = sentence(proposal.rule.trim());
  if (proposal.when) line += ` ${when}: ${sentence(proposal.when.trim())}`;
  if (proposal.why) line += ` ${why}: ${sentence(proposal.why.trim())}`;
  return line;
}

/** The heading of the section that holds a file's rules. */
export function rulesSectionTitle(path: string, lang: Lang = "it"): string {
  const global = path.toLowerCase() === CONTEXT_FILE;
  if (lang === "en") return global ? "Global rules" : "Project rules";
  return global ? "Regole globali" : "Regole del progetto";
}

function findSection(lines: string[], path: string): { start: number; end: number } | null {
  const wanted =
    path.toLowerCase() === CONTEXT_FILE ? /^##\s+(?:regole globali|global rules)\b/i : /^##\s+(?:regole|rules|project rules)\b/i;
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
  const item = `- ${rule.trim()}`;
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
