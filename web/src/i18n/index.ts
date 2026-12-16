/**
 * The interface's languages. Italian (the original) and English (the fallback) are part of
 * the app; every other language is loaded when it is chosen, so it costs nothing to the rest.
 * To add one, copy the *.en.ts files in messages/ to *.<code>.ts, translate them, and add the
 * language to LANGUAGES below (see CONTRIBUTING.md). A missing text falls back to English, then Italian.
 */

import { useSyncExternalStore } from "react";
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

/** The languages as a select's options, each name in its own language. */
export const LANGUAGE_OPTIONS = LANGUAGES.map((language) => ({ value: language.code, label: language.name, lang: language.code }));

const it = { ...appIt, ...setupIt, ...connectIt };
export type MessageKey = keyof typeof it;
type Dictionary = Partial<Record<MessageKey, string>>;

/** The languages loaded so far; Italian and English always are. */
const DICTIONARIES: Partial<Record<Lang, Dictionary>> = {
  it,
  en: { ...appEn, ...setupEn, ...connectEn },
};

/** The other languages' files, one chunk each, fetched on first use. */
const FILES = import.meta.glob<Record<string, Dictionary>>(["./messages/*.*.ts", "!./messages/*.it.ts", "!./messages/*.en.ts"]);

const isLang = (code: string): code is Lang => LANGUAGES.some((language) => language.code === code);

async function load(lang: Lang): Promise<void> {
  if (DICTIONARIES[lang]) return;
  const parts = await Promise.all(
    Object.entries(FILES)
      .filter(([path]) => path.endsWith(`.${lang}.ts`))
      .map(([, file]) => file()),
  );
  DICTIONARIES[lang] = Object.assign({}, ...parts.flatMap((module) => Object.values(module)));
}

const STORAGE_KEY = "oam-lang";
const listeners = new Set<() => void>();

function detect(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && isLang(saved)) return saved;
  } catch {
    // storage unavailable: use the browser's language
  }
  for (const tag of navigator.languages ?? [navigator.language]) {
    const code = tag.slice(0, 2).toLowerCase();
    if (isLang(code)) return code;
  }
  return "en";
}

/** The server renders a few pages itself (an assistant's consent page): it reads the language from this cookie. */
function rememberForServer(lang: Lang): void {
  document.cookie = `oam-lang=${lang}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
}

function apply(lang: Lang): void {
  current = lang;
  document.documentElement.lang = lang;
  rememberForServer(lang);
}

let current: Lang = "en";
let wanted: Lang = detect();

/** Resolves once the starting language is loaded: the app renders after it, in English if it could not load. */
export const ready: Promise<void> = load(wanted).then(
  () => apply(wanted),
  () => apply("en"),
);

export function getLang(): Lang {
  return current;
}

/** Switches the language, once its texts are loaded; if they can't load, the language stays as it is. */
export async function setLang(lang: Lang): Promise<void> {
  if (!isLang(lang)) return;
  wanted = lang;
  try {
    await load(lang);
  } catch {
    return;
  }
  if (wanted !== lang || lang === current) return; // another choice came after this one
  apply(lang);
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // not saved: still applied for this visit
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The current language; components using it re-render when it changes. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang);
}

/** A text in the current language, with {placeholders} filled in. */
export function t(key: MessageKey, values: Record<string, string | number> = {}): string {
  return textIn(current, key, values);
}

/** Loads a language's texts without switching to it: for what is written in the memory's language. */
export const loadLanguage = load;

/** A text in a given language, once loaded (English until then), with {placeholders} filled in. */
export function textIn(lang: Lang, key: MessageKey, values: Record<string, string | number> = {}): string {
  const text = DICTIONARIES[lang]?.[key] ?? DICTIONARIES.en?.[key] ?? it[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match));
}

/** For components: re-renders on a language change and returns t. */
export function useT(): typeof t {
  useLang();
  return t;
}

const pluralRules = new Map<Lang, Intl.PluralRules>();

/**
 * Picks the singular or plural key by count, by the language's own rules: tn("app.notes", n) uses
 * "app.notes.one" or "app.notes.other" (French says "0 note", Japanese has one form for every count).
 */
export function tn(base: string, count: number, values: Record<string, string | number> = {}): string {
  let rules = pluralRules.get(current);
  if (!rules) pluralRules.set(current, (rules = new Intl.PluralRules(current)));
  const exact = `${base}.${rules.select(count)}`;
  const key = (exact in (DICTIONARIES[current] ?? {}) ? exact : `${base}.${count === 1 ? "one" : "other"}`) as MessageKey;
  return t(key, { n: count, ...values });
}
