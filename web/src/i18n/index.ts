/**
 * The interface's languages. Italian (the original) and English (the fallback) are part of
 * the app; every other language is loaded when it is chosen, so it costs nothing to the rest.
 * To add one, copy the *.en.ts files in messages/ to *.<code>.ts, translate them, and add the
 * language to LANGUAGES in translate.ts (see CONTRIBUTING.md). A missing text falls back to English, then Italian.
 */

import { useSyncExternalStore } from "react";
import { addTexts, type Dictionary, getLang, hasTexts, type Lang, LANGUAGES, onLanguage, showIn, t } from "./translate.ts";

export { getLang, type Lang, LANGUAGES, type MessageKey, type PluralBase, t, textIn, tn } from "./translate.ts";

/** The languages as a select's options, each name in its own language. */
export const LANGUAGE_OPTIONS = LANGUAGES.map((language) => ({ value: language.code, label: language.name, lang: language.code }));

/** The files of the languages that are not part of the app, one chunk each, fetched on first use. */
const FILES = import.meta.glob<Record<string, Dictionary>>(["./messages/*.*.ts", "!./messages/*.it.ts", "!./messages/*.en.ts"]);

const isLang = (code: string): code is Lang => LANGUAGES.some((language) => language.code === code);

/** Loads a language's texts without switching to it: for what is written in the memory's language. */
export async function loadLanguage(lang: Lang): Promise<void> {
  if (hasTexts(lang)) return;
  const parts = await Promise.all(
    Object.entries(FILES)
      .filter(([path]) => path.endsWith(`.${lang}.ts`))
      .map(([, file]) => file()),
  );
  addTexts(lang, Object.assign({}, ...parts.flatMap((module) => Object.values(module))));
}

const STORAGE_KEY = "oam-lang";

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
  document.documentElement.lang = lang;
  rememberForServer(lang);
  showIn(lang);
}

let wanted: Lang = detect();

/** Resolves once the starting language is loaded: the app renders after it, in English if it could not load. */
export const ready: Promise<void> = loadLanguage(wanted).then(
  () => apply(wanted),
  () => apply("en"),
);

/**
 * Switches the language, once its texts are loaded. False when they can't load: the language stays
 * as it is, and whoever asked says so.
 */
export async function setLang(lang: Lang): Promise<boolean> {
  wanted = lang;
  try {
    await loadLanguage(lang);
  } catch {
    return wanted !== lang; // another choice came after this one
  }
  if (wanted !== lang || lang === getLang()) return true;
  apply(lang);
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // not saved: still applied for this visit
  }
  return true;
}

/** The current language; components using it re-render when it changes. */
export function useLang(): Lang {
  return useSyncExternalStore(onLanguage, getLang, getLang);
}

/** For components: re-renders on a language change and returns t. */
export function useT(): typeof t {
  useLang();
  return t;
}
