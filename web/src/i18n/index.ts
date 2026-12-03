/**
 * The interface's languages. Italian and English ship with the app; anyone can
 * add another one: copy the *.en.ts files in messages/ to *.<code>.ts, translate
 * them, and register the language in LANGUAGES and DICTIONARIES below
 * (see CONTRIBUTING.md). A missing text falls back to English, then Italian.
 */

import { useSyncExternalStore } from "react";
import { appEn } from "./messages/app.en.ts";
import { appIt } from "./messages/app.it.ts";
import { connectEn } from "./messages/connect.en.ts";
import { connectIt } from "./messages/connect.it.ts";
import { setupEn } from "./messages/setup.en.ts";
import { setupIt } from "./messages/setup.it.ts";

export type Lang = "it" | "en";

/** Languages offered in the interface, with their own names. */
export const LANGUAGES: ReadonlyArray<{ code: Lang; name: string }> = [
  { code: "it", name: "Italiano" },
  { code: "en", name: "English" },
];

const it = { ...appIt, ...setupIt, ...connectIt };
export type MessageKey = keyof typeof it;
type Dictionary = Partial<Record<MessageKey, string>>;

const DICTIONARIES: Record<Lang, Dictionary> = {
  it,
  en: { ...appEn, ...setupEn, ...connectEn },
};

const STORAGE_KEY = "oam-lang";
const listeners = new Set<() => void>();

function detect(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && saved in DICTIONARIES) return saved as Lang;
  } catch {
    // storage unavailable: use the browser's language
  }
  for (const tag of navigator.languages ?? [navigator.language]) {
    const code = tag.slice(0, 2).toLowerCase();
    if (code in DICTIONARIES) return code as Lang;
  }
  return "en";
}

/** The server renders a few pages itself (an assistant's consent page): it reads the language from this cookie. */
function rememberForServer(lang: Lang): void {
  document.cookie = `oam-lang=${lang}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
}

let current: Lang = detect();
document.documentElement.lang = current;
rememberForServer(current);

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang): void {
  if (!(lang in DICTIONARIES) || lang === current) return;
  current = lang;
  document.documentElement.lang = lang;
  rememberForServer(lang);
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
  const text = DICTIONARIES[current][key] ?? DICTIONARIES.en[key] ?? DICTIONARIES.it[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match));
}

/** For components: re-renders on a language change and returns t. */
export function useT(): typeof t {
  useLang();
  return t;
}

/** Picks the singular or plural key by count: tn("app.notes", n) uses "app.notes.one" / "app.notes.other". */
export function tn(base: string, count: number, values: Record<string, string | number> = {}): string {
  const key = `${base}.${count === 1 ? "one" : "other"}` as MessageKey;
  return t(key, { n: count, ...values });
}
