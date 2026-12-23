/** One rule of a note, as its form on the page starts from it and finds it again. Pure: Node tests it. */

import type { Lang } from "../../../src/layouts.ts";
import { type Item, itemWithText, ruleGroups, ruleWithScope, type Section, sectionByName, sectionsOf, under } from "../../../src/sections.ts";
import { eolOf, singleLine } from "../../../src/text.ts";
import { splitRule } from "../../../src/vocabulary.ts";

/** What is in a rule's form, and which rule it is of. */
export interface RuleDraft {
  /** The rule's line as it was, for one that is being changed; null for a new one. */
  was: string | null;
  /** The section it is in, or goes in. */
  group: string | null;
  rule: string;
  when: string;
  why: string;
  /** The lines it was sent as, that its note didn't have: when an answer got lost, one of them is there by now. */
  sent?: string[];
}

const EMPTY = { rule: "", when: "", why: "" };

// ---- where a form is ----------------------------------------------------------------------------
// A place is written as NoteEdit.editing (web/src/markdown.tsx) says it: "line:<n>" on a rule, "add:<group>" for a new one.

/** The line (0-based) of the rule a place is on; null for a new one's. */
export const lineOf = (place: string): number | null => (place.startsWith("line:") ? Number(place.slice("line:".length)) : null);

/** The first item of a note that is the one looked for, and its section. */
function findRule(content: string, is: (item: Item, section: Section) => boolean): { item: Item; group: string } | null {
  for (const section of sectionsOf(content)) {
    const item = section.items.find((one) => is(one, section));
    if (item) return { item, group: section.path };
  }
  return null;
}

/** The rule on a line of the note (0-based): its text without the list's marker, and its section. */
export function ruleAt(content: string, line: number): { text: string; group: string } | null {
  const there = findRule(content, (item) => item.start === line);
  return there && { text: there.item.text, group: there.group };
}

/** What the form in a place starts with; null when the note has no rule there. */
export function startRule(place: string, content: string): RuleDraft | null {
  const line = lineOf(place);
  if (line === null) return { was: null, group: place.slice("add:".length), ...EMPTY };
  const there = ruleAt(content, line);
  return there && { was: there.text, group: there.group, ...splitRule(there.text) };
}

/** Where the same rule is in another version of the note: its line, or for a new one its group. Null when it isn't there as it was. */
export function sameRule({ was, group }: RuleDraft, content: string): string | null {
  if (was !== null) {
    const item = itemWithText(content, was, group);
    return item && item.n !== null ? `line:${item.start}` : null;
  }
  const there = group === null ? null : sectionByName(ruleGroups(sectionsOf(content)), group);
  return there && `add:${there.path}`;
}

/** As sameRule, and with the same lines under it: they go away with the rule, and the form doesn't show them. */
export function sameWhole(draft: RuleDraft, { place, file }: { place: string; file: { content: string } }, content: string): string | null {
  const linesAt = (where: string, text: string) => {
    const there = findRule(text, (item) => item.start === lineOf(where));
    return there ? under(text, there.item).join("\n") : "";
  };
  const there = sameRule(draft, content);
  return there !== null && linesAt(there, content) === linesAt(place, file.content) ? there : null;
}

/**
 * Where a rule's text goes on in the note as it is now: on its rule, wherever its line is, else as a new one in
 * its group, or in the last one. Null when the page has no place for a rule any more.
 */
export function placeOf(draft: RuleDraft, content: string): string | null {
  const same = sameRule(draft, content) ?? sameRule({ ...draft, was: null }, content);
  const last = ruleGroups(sectionsOf(content)).at(-1);
  return same ?? (last ? `add:${last.path}` : null);
}

// ---- what is in it ------------------------------------------------------------------------------

/** Whether something was written in the form. */
export function ruleChanged({ was, rule, when, why }: RuleDraft): boolean {
  const before = was === null ? EMPTY : splitRule(was);
  return rule !== before.rule || when !== before.when || why !== before.why;
}

/** The rule of a note that says what a line does, written in any language's way. */
function ruleSaying(line: string, content: string) {
  const parts = (text: string) => Object.values(splitRule(text)).map((part) => singleLine(part).replace(/[.。]$/, "")).join("\n");
  const wanted = parts(line);
  return findRule(content, (item, section) => section.rules && parts(item.text) === wanted);
}

/** Whether the note has this very rule already: a save landed, and its answer got lost. */
export const hasRule = (draft: RuleDraft, content: string): boolean => ruleSaying(ruleWithScope(draft, "en"), content) !== null;

/** The draft as it is sent to a note. */
export const asSent = (draft: RuleDraft, content: string): RuleDraft =>
  hasRule(draft, content) ? draft : { ...draft, sent: [...(draft.sent ?? []), ruleWithScope(draft, "en")] };

/** The draft as a change to the rule that a save of it left in the note, when its answer got lost and more was written since. */
export function landed(draft: RuleDraft, content: string): RuleDraft {
  if (draft.was !== null && sameRule(draft, content) !== null) return draft;
  for (const line of draft.sent ?? []) {
    const there = ruleSaying(line, content);
    if (there) return { ...draft, was: there.item.text, group: there.group, sent: undefined };
  }
  return draft;
}

/** The note with a rule's text at its end, for the owner to put where it belongs. */
export function withRuleAtEnd(content: string, draft: RuleDraft, lang: Lang): string {
  const eol = eolOf(content);
  return `${content.trimEnd()}${content.trim() ? `${eol}${eol}` : ""}${ruleWithScope(draft, lang)}${eol}`;
}
