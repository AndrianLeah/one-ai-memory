/**
 * The starter notes the wizard writes into an empty memory, in the memory's language
 * (src/memory/<code>.ts), and the names of the files the server treats specially
 * (src/layouts.ts).
 */

import { type Lang, LAYOUTS } from "./layouts.ts";
import { de } from "./memory/de.ts";
import { en } from "./memory/en.ts";
import { es } from "./memory/es.ts";
import { fr } from "./memory/fr.ts";
import { it } from "./memory/it.ts";
import { ja } from "./memory/ja.ts";
import { ko } from "./memory/ko.ts";
import { pt } from "./memory/pt.ts";
import type { Starter } from "./memory/starter.ts";
import { zh } from "./memory/zh.ts";

export const STARTERS: Record<Lang, Starter> = { it, en, de, es, fr, ja, ko, pt, zh };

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
