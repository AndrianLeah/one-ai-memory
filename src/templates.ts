/**
 * The starter notes the wizard writes into an empty memory, in the memory's language
 * (src/memory/<code>.ts), and the names of the files the server treats specially
 * (src/layouts.ts).
 */

import { type Lang, type Layout, LAYOUTS, MEMORY_LANGS } from "./layouts.ts";
import { de } from "./memory/de.ts";
import { en } from "./memory/en.ts";
import { es } from "./memory/es.ts";
import { fr } from "./memory/fr.ts";
import { it } from "./memory/it.ts";
import { ja } from "./memory/ja.ts";
import { ko } from "./memory/ko.ts";
import { pt } from "./memory/pt.ts";
import { zh } from "./memory/zh.ts";

export { type Layout, LAYOUTS };

/** A language's starter notes. */
export interface Starter {
  /** The answers' language a new context.md names when the owner gave none. */
  answerLanguage: string;
  /** The global rules a new context.md starts with when the owner gave none. */
  defaultRules: string[];
  /** The rules line of a context.md without rules. */
  emptyRule: string;
  /** context.md, with {name}, {work}, {answerLanguage} and {rules} to fill in. */
  context: string;
  proposals: string;
  lessons: string;
  projectTemplate: string;
}

export const STARTERS: Record<Lang, Starter> = { it, en, de, es, fr, ja, ko, pt, zh };

/**
 * The language an existing memory is written in, from its file names; null when they don't tell.
 * Languages share a few names (diario/, journal/): the one with the most of its names wins, and
 * between those, the first of MEMORY_LANGS, except Italian against English, which stays unknown.
 */
export function memoryLangOf(paths: Iterable<string>): Lang | null {
  const list = [...paths];
  const score = (layout: Layout) =>
    [
      list.includes(layout.proposals),
      list.includes(layout.lessons),
      list.some((p) => p.startsWith(layout.projects)),
      list.some((p) => p.startsWith(layout.journal)),
    ].filter(Boolean).length;
  const scores = MEMORY_LANGS.map((lang) => [lang, score(LAYOUTS[lang])] as const);
  const best = Math.max(...scores.map(([, n]) => n));
  if (best === 0) return null;
  const winners = scores.filter(([, n]) => n === best).map(([lang]) => lang);
  if (winners.includes("it") && winners.includes("en")) return null;
  return winners[0]!;
}

/** The memory's folders and special files: from its files when they tell, else from the language. */
export function layoutOf(paths: Iterable<string>, lang: Lang): Layout {
  return LAYOUTS[memoryLangOf(paths) ?? lang];
}

/** The proposals file actually used: the one present in the memory, else the language's. */
export function proposalsFileOf(paths: Iterable<string>, lang: Lang): string {
  const all = new Set(paths);
  if (all.has(LAYOUTS[lang].proposals)) return LAYOUTS[lang].proposals;
  for (const layout of Object.values(LAYOUTS)) if (all.has(layout.proposals)) return layout.proposals;
  return LAYOUTS[lang].proposals;
}

export interface Profile {
  name?: string;
  work?: string;
  answerLanguage?: string;
  rules?: string[];
}

export function defaultRules(lang: Lang): string[] {
  return [...STARTERS[lang].defaultRules];
}

const clean = (text: string | undefined, max: number) =>
  (text ?? "").replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, " ").replace(/[^\S\u00a0\u202f]+/g, " ").trim().slice(0, max); // French keeps its non-breaking spaces

export function buildContext(lang: Lang, profile: Profile = {}): string {
  const starter = STARTERS[lang];
  const rules = (profile.rules ?? starter.defaultRules).map((r) => clean(r, 300)).filter(Boolean).slice(0, 30);
  const values: Record<string, string> = {
    name: clean(profile.name, 80) || "…",
    work: clean(profile.work, 160) || "…",
    answerLanguage: clean(profile.answerLanguage, 40) || starter.answerLanguage,
    rules: rules.length ? rules.map((r) => `- ${r}`).join("\n") : starter.emptyRule,
  };
  // One pass: what the owner wrote is never read again as a placeholder.
  return starter.context.replace(/\{(name|work|answerLanguage|rules)\}/g, (_, key: string) => values[key]!);
}

/** Every starter file, path → content. */
export function starterFiles(lang: Lang, profile: Profile = {}): Record<string, string> {
  const layout = LAYOUTS[lang];
  const starter = STARTERS[lang];
  return {
    [layout.context]: buildContext(lang, profile),
    [layout.proposals]: starter.proposals,
    [layout.lessons]: starter.lessons,
    [layout.projectTemplate]: starter.projectTemplate,
  };
}
