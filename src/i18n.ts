/**
 * The server's own words: pages it renders (consent, messages), errors the web interface
 * shows, and commit subjects (in the memory's language). The words are in src/messages/,
 * a file for each language. The web interface has its own dictionaries in web/src/i18n/.
 */

import { isLang, type Lang } from "./layouts.ts";
import { de } from "./messages/de.ts";
import { en } from "./messages/en.ts";
import { es } from "./messages/es.ts";
import { fr } from "./messages/fr.ts";
import { it, type ServerMessages } from "./messages/it.ts";
import { ja } from "./messages/ja.ts";
import { ko } from "./messages/ko.ts";
import { pt } from "./messages/pt.ts";
import { zh } from "./messages/zh.ts";

/** The interface sends X-OAM-Lang; pages read the interface's cookie, then the browser's Accept-Language. */
export function pickLang(request: Request): Lang {
  const explicit = request.headers.get("X-OAM-Lang")?.trim().toLowerCase();
  if (isLang(explicit)) return explicit;
  const cookie = /(?:^|;\s*)oam-lang=([a-z]{2})\b/.exec(request.headers.get("Cookie") ?? "")?.[1];
  if (isLang(cookie)) return cookie;
  const accept = (request.headers.get("Accept-Language") ?? "").toLowerCase();
  for (const part of accept.split(",")) {
    const tag = part.trim().slice(0, 2);
    if (isLang(tag)) return tag;
  }
  return "en";
}

export const MESSAGES: Record<Lang, ServerMessages> = { it, en, de, es, fr, ja, ko, pt, zh };

export type MessageKey = keyof ServerMessages;

/** A message, with {placeholders} filled in. Placeholder values are inserted as given: escape HTML before. */
export function t(lang: Lang, key: MessageKey, values: Record<string, string> = {}): string {
  const text = MESSAGES[lang][key];
  return text.replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? "");
}
