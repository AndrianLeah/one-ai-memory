/** Dates in the interface language: "2 ore fa", "ieri", "3 dic" (or "2 hours ago", "yesterday", "Dec 3"). */

import { getLang, type Lang, t } from "./i18n/index.ts";

interface Formats {
  relative: Intl.RelativeTimeFormat;
  dayMonth: Intl.DateTimeFormat;
  dayMonthYear: Intl.DateTimeFormat;
  timeOfDay: Intl.DateTimeFormat;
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

/** "adesso", "5 minuti fa", "2 ore fa", "ieri", "3 giorni fa", then "3 dic". */
export function ago(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "";
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "";
  const diff = now - time;
  const { relative } = formats();
  if (diff < MINUTE) return t("app.time.now");
  if (diff < HOUR) return relative.format(-Math.round(diff / MINUTE), "minute");
  const days = Math.round((startOfDay(now) - startOfDay(time)) / DAY);
  if (days === 0) return relative.format(-Math.round(diff / HOUR), "hour");
  if (days < 7) return relative.format(-days, "day");
  return shortDate(iso, now);
}

/** "oggi, 10:42", "ieri, 18:05", or "3 dic, 09:10". */
export function dayAndTime(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "";
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "";
  const days = Math.round((startOfDay(now) - startOfDay(time)) / DAY);
  const day = days === 0 ? t("app.time.today") : days === 1 ? t("app.time.yesterday") : shortDate(iso, now);
  return t("app.time.dayAndTime", { day, time: formats().timeOfDay.format(time) });
}

export function shortDate(iso: string, now = Date.now()): string {
  const time = Date.parse(iso);
  const sameYear = new Date(time).getFullYear() === new Date(now).getFullYear();
  const { dayMonth, dayMonthYear } = formats();
  return (sameYear ? dayMonth : dayMonthYear).format(time).replace(".", "");
}

export function longDate(iso: string): string {
  return formats().dayMonthYear.format(Date.parse(iso)).replace(".", "");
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

/** The current month's name, for "approvate a dicembre". */
export function thisMonthName(): string {
  return formats().monthName.format(new Date());
}

export function daysUntil(iso: string, now = Date.now()): number {
  return Math.ceil((Date.parse(iso) - now) / DAY);
}
