/**
 * The interface's languages and its texts in the one shown, plurals included. No browser here, so Node can
 * test it: choosing, remembering and loading a language is in index.ts, which the pages import.
 */

import { appEn } from "./messages/app.en.ts";
import { appIt } from "./messages/app.it.ts";
import { connectEn } from "./messages/connect.en.ts";
import { connectIt } from "./messages/connect.it.ts";
import { setupEn } from "./messages/setup.en.ts";
import { setupIt } from "./messages/setup.it.ts";

/** Languages offered in the interface, each with its own name, in the order the list shows them. */
export const LANGUAGES = [
  { code: "de", name: "Deutsch" },
  { code: "en", name: "English" },
  { code: "es", name: "Español" },
  { code: "fr", name: "Français" },
  { code: "it", name: "Italiano" },
  { code: "pt", name: "Português (Brasil)" },
  { code: "ja", name: "日本語" },
  { code: "ko", name: "한국어" },
  { code: "zh", name: "简体中文" },
] as const;

export type Lang = (typeof LANGUAGES)[number]["code"];

const it = { ...appIt, ...setupIt, ...connectIt };
export type MessageKey = keyof typeof it;
export type Dictionary = Partial<Record<MessageKey, string>>;
export type Values = Record<string, string | number>;

/** A counted text: "app.library.notes" has "app.library.notes.one" and "app.library.notes.other". */
export type PluralBase = { [K in MessageKey]: K extends `${infer Base}.one` ? (`${Base}.other` extends MessageKey ? Base : never) : never }[MessageKey];

/** The languages loaded so far; Italian and English always are. */
const DICTIONARIES: Partial<Record<Lang, Dictionary>> = {
  it,
  en: { ...appEn, ...setupEn, ...connectEn },
};

export const hasTexts = (lang: Lang): boolean => lang in DICTIONARIES;

export function addTexts(lang: Lang, texts: Dictionary): void {
  DICTIONARIES[lang] = texts;
}

let current: Lang = "en";
const listeners = new Set<() => void>();

export const getLang = (): Lang => current;

/** Shows the interface in a language whose texts are loaded. */
export function showIn(lang: Lang): void {
  if (lang === current) return;
  current = lang;
  for (const listener of listeners) listener();
}

/** Calls the listener when the language changes; returns the function that stops it. */
export function onLanguage(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** A text in a given language, once loaded (English until then), with {placeholders} filled in. */
export function textIn(lang: Lang, key: MessageKey, values: Values = {}): string {
  const text = DICTIONARIES[lang]?.[key] ?? DICTIONARIES.en?.[key] ?? it[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match));
}

/** A text in the current language, with {placeholders} filled in. */
export const t = (key: MessageKey, values?: Values): string => textIn(current, key, values);

const pluralRules = new Map<Lang, Intl.PluralRules>();

/**
 * Picks the singular or plural key by count, by the language's own rules: tn("app.library.notes", n) uses
 * "app.library.notes.one" or ".other" (French says "0 note", Japanese has one form for every count).
 */
export function tn(base: PluralBase, count: number, values?: Values): string {
  let rules = pluralRules.get(current);
  if (!rules) pluralRules.set(current, (rules = new Intl.PluralRules(current)));
  const exact = `${base}.${rules.select(count)}`;
  const key = (exact in (DICTIONARIES[current] ?? {}) ? exact : `${base}.${count === 1 ? "one" : "other"}`) as MessageKey;
  return t(key, { n: count, ...values });
}
