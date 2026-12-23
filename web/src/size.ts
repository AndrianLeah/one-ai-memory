/** Sizes as the pages say them, with the language's own numbers. */

import { getLang, t, tn } from "./i18n/translate.ts";

/** About how many tokens a text takes, to the nearest hundred: one every four bytes. */
export const aboutTokens = (bytes: number): string => new Intl.NumberFormat(getLang()).format(Math.round(bytes / 4 / 100) * 100);

/** A file's size: "812 bytes", "3.0 KB". */
export function fileSize(bytes: number): string {
  if (bytes < 1024) return tn("app.note.bytes", bytes);
  return t("app.note.kilobytes", { size: new Intl.NumberFormat(getLang(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(bytes / 1024) });
}

export const kilobytes = (bytes: number): string => new Intl.NumberFormat(getLang(), { maximumFractionDigits: 1 }).format(bytes / 1024);
