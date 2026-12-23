/** Dates in the interface language: "2 ore fa", "ieri", "3 dic" (or "2 hours ago", "yesterday", "Dec 3"). */

import type { Lang } from "./i18n/index.ts";
import { getLang, t } from "./i18n/translate.ts";

interface Formats {
  relative: Intl.RelativeTimeFormat;
  dayMonth: Intl.DateTimeFormat;
  dayMonthYear: Intl.DateTimeFormat;
  timeOfDay: Intl.DateTimeFormat;
  clock: Intl.DateTimeFormat;
  monthName: Intl.DateTimeFormat;
}

const cache = new Map<Lang, Formats>();

/** The formatters of a language (the interface's by default), made once. */
function formats(lang: Lang = getLang()): Formats {
  let found = cache.get(lang);
  if (!found) {
    found = {
      relative: new Intl.RelativeTimeFormat(lang, { numeric: "auto" }),
      dayMonth: new Intl.DateTimeFormat(lang, { day: "numeric", month: "short" }),
      dayMonthYear: new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", year: "numeric" }),
      timeOfDay: new Intl.DateTimeFormat(lang, { hour: "2-digit", minute: "2-digit" }),
      clock: new Intl.DateTimeFormat(lang, { hour: "numeric", minute: "2-digit" }),
      monthName: new Intl.DateTimeFormat(lang, { month: "long" }),
    };
    cache.set(lang, found);
  }
  return found;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function startOfDay(time: number): number {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/** How many days ago on the reader's calendar: 0 today, 1 yesterday. */
export function daysAgo(iso: string, now = Date.now()): number {
  return Math.round((startOfDay(now) - startOfDay(Date.parse(iso))) / DAY);
}

/** The reader's day, "2026-12-03": in Rome at 00:30 it is already tomorrow for UTC's date. */
export function localDay(when: string | number = Date.now()): string {
  return new Date(when).toLocaleDateString("sv"); // Swedish dates are YYYY-MM-DD
}

/** The reader's month, "2026-12", as journal files are named. */
export function localMonth(when?: string | number): string {
  return localDay(when).slice(0, 7);
}

/** "adesso", "5 minuti fa", "2 ore fa", "ieri", "3 giorni fa", then "3 dic". */
export function ago(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "";
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "";
  const diff = now - time;
  const { relative } = formats();
  if (diff < MINUTE) return t("app.time.now");
  if (diff < HOUR) return relative.format(-Math.round(diff / MINUTE), "minute");
  const days = daysAgo(iso, now);
  if (days === 0) return relative.format(-Math.round(diff / HOUR), "hour");
  if (days < 7) return relative.format(-days, "day");
  return shortDate(iso, now);
}

/** "oggi, 10:42", "ieri, 18:05", or "3 dic, 09:10". */
export function dayAndTime(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "";
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "";
  const days = daysAgo(iso, now);
  const day = days === 0 ? t("app.time.today") : days === 1 ? t("app.time.yesterday") : shortDate(iso, now);
  return t("app.time.dayAndTime", { day, time: formats().timeOfDay.format(time) });
}

/** The time alone, without a leading zero where the language leaves it out ("9:05 AM"): for a row under its day. */
export function clockTime(iso: string): string {
  return formats().clock.format(new Date(iso));
}

/** Without the point of a shortened month ("3 déc."); the one of a German day stays ("3. Dez"). */
const withoutPoint = (date: string) => date.replace(/(\p{L})\./u, "$1");

export function shortDate(iso: string, now = Date.now()): string {
  const time = Date.parse(iso);
  const sameYear = new Date(time).getFullYear() === new Date(now).getFullYear();
  const { dayMonth, dayMonthYear } = formats();
  return withoutPoint((sameYear ? dayMonth : dayMonthYear).format(time));
}

export function longDate(iso: string): string {
  return withoutPoint(formats().dayMonthYear.format(Date.parse(iso)));
}

/** "dicembre" (or "December") for a diary file named 2026-12.md; `lang` defaults to the interface's. */
export function monthOf(yearMonth: string, lang?: Lang): string | null {
  const match = /^(\d{4})-(\d{2})$/.exec(yearMonth);
  if (!match) return null;
  return formats(lang).monthName.format(new Date(Number(match[1]), Number(match[2]) - 1, 1));
}

/** A month and its year as the language writes them: "dicembre 2026", "December 2026", "2026年12月". */
export function monthAndYear(yearMonth: string, lang?: Lang): string | null {
  const match = /^(\d{4})-(\d{2})$/.exec(yearMonth);
  if (!match) return null;
  return new Intl.DateTimeFormat(lang ?? getLang(), { month: "long", year: "numeric" }).format(new Date(Number(match[1]), Number(match[2]) - 1, 1));
}

export function daysUntil(iso: string, now = Date.now()): number {
  return Math.ceil((Date.parse(iso) - now) / DAY);
}
