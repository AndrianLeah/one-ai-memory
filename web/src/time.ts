/** Dates in Italian: "2 ore fa", "ieri", "3 dic". */

const relative = new Intl.RelativeTimeFormat("it", { numeric: "auto" });
const dayMonth = new Intl.DateTimeFormat("it", { day: "numeric", month: "short" });
const dayMonthYear = new Intl.DateTimeFormat("it", { day: "numeric", month: "short", year: "numeric" });
const timeOfDay = new Intl.DateTimeFormat("it", { hour: "2-digit", minute: "2-digit" });
const monthName = new Intl.DateTimeFormat("it", { month: "long" });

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
  if (diff < MINUTE) return "adesso";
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
  const day = days === 0 ? "oggi" : days === 1 ? "ieri" : shortDate(iso, now);
  return `${day}, ${timeOfDay.format(time)}`;
}

export function shortDate(iso: string, now = Date.now()): string {
  const time = Date.parse(iso);
  const sameYear = new Date(time).getFullYear() === new Date(now).getFullYear();
  return (sameYear ? dayMonth : dayMonthYear).format(time).replace(".", "");
}

export function longDate(iso: string): string {
  return dayMonthYear.format(Date.parse(iso)).replace(".", "");
}

/** "dicembre" for a diary file named 2026-12.md. */
export function monthOf(yearMonth: string): string | null {
  const match = /^(\d{4})-(\d{2})$/.exec(yearMonth);
  if (!match) return null;
  return monthName.format(new Date(Number(match[1]), Number(match[2]) - 1, 1));
}

export function daysUntil(iso: string, now = Date.now()): number {
  return Math.ceil((Date.parse(iso) - now) / DAY);
}
