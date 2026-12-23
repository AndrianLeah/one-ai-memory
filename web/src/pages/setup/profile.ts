/**
 * The introduction of step 3: the rules it suggests and the text they become. What goes into the memory
 * is written in the memory's language (chosen at step 1), whatever language the interface is in.
 */

import { type Lang, textIn } from "../../i18n/translate.ts";

type StarterRule = "noSensitive" | "projectRules" | "concise";

export interface Rule {
  id: number;
  kind: "language" | StarterRule | "custom";
  /** Only for the owner's own rules. */
  text: string;
  checked: boolean;
}

export const INITIAL_RULES: Rule[] = [
  { id: 1, kind: "language", text: "", checked: true },
  { id: 2, kind: "noSensitive", text: "", checked: true },
  { id: 3, kind: "projectRules", text: "", checked: true },
  { id: 4, kind: "concise", text: "", checked: false },
];

/** How many rules the form takes before it stops offering another. */
export const MAX_RULES = 30;

/** The name of a language the assistants can answer in, as the memory's language calls it. */
export const answerNameIn = (memoryLang: Lang, answer: Lang): string => textIn(memoryLang, `setup.memory.language.${answer}`);

export function ruleText(rule: Rule, memoryLang: Lang, answer: Lang): string {
  if (rule.kind === "custom") return rule.text;
  if (rule.kind === "language") return textIn(memoryLang, "setup.memory.answerIn", { language: answerNameIn(memoryLang, answer) });
  return textIn(memoryLang, `setup.memory.${rule.kind}`);
}

/** The rules to write: the ticked ones that say something. */
export const chosenRules = (rules: Rule[], memoryLang: Lang, answer: Lang): string[] =>
  rules
    .filter((rule) => rule.checked)
    .map((rule) => ruleText(rule, memoryLang, answer).trim())
    .filter(Boolean);

/** A new rule of the owner's own, empty and ticked. */
export const ownRule = (rules: Rule[]): Rule => ({ id: rules.reduce((max, rule) => Math.max(max, rule.id), 0) + 1, kind: "custom", text: "", checked: true });
