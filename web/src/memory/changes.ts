/** The Activity page's list of changes, read a page at a time while new ones arrive. Pure: Node tests it. */

import type { Change, CommitDetail } from "../../../src/api-types.ts";
import { t } from "../i18n/translate.ts";
import { daysAgo, localDay, shortDate } from "../time.ts";

/** Changes in a row, newest first, and whether there are older ones. */
interface Listed {
  commits: Change[];
  more: boolean;
}

/** How many changes the server gives at a time (PAGE in src/web/history.ts): older pages are counted by it. */
export const PAGE_SIZE = 30;

export const NOTHING_LISTED: Listed = { commits: [], more: false };

/** The first page was read again: what was listed under it stays, unless so much is new that the two don't touch. */
export function withNewest(list: Listed, first: Listed): Listed {
  const last = first.commits.at(-1)?.sha;
  const at = list.commits.findIndex((change) => change.sha === last);
  const under = at < 0 ? [] : list.commits.slice(at + 1);
  return under.length ? { commits: [...first.commits, ...under], more: list.more } : first;
}

/**
 * The page that holds what follows the last change listed. Pages are counted from the newest change, which
 * moves: the page may start with some that are listed already.
 */
export const olderPage = (list: Listed, size: number): number => Math.floor(list.commits.length / size) + 1;

/** An older page, asked for when `after` was the last change listed. If the list started again meanwhile, it is not what comes next. */
export function withOlder(list: Listed, older: Listed, after: string): Listed {
  if (list.commits.at(-1)?.sha !== after) return list;
  const there = new Set(list.commits.map((change) => change.sha));
  return { commits: [...list.commits, ...older.commits.filter((change) => !there.has(change.sha))], more: older.more };
}

/** By the reader's days: today, yesterday, then the date. */
export function byDay(changes: Change[], now = Date.now()): Array<{ key: string; label: string; changes: Change[] }> {
  const labelOf = (iso: string) => {
    const days = daysAgo(iso, now);
    return days === 0 ? t("app.activity.today") : days === 1 ? t("app.activity.yesterday") : shortDate(iso, now);
  };
  const days = new Map<string, Change[]>();
  for (const change of changes) {
    const key = change.date ? localDay(change.date) : "";
    days.set(key, [...(days.get(key) ?? []), change]);
  }
  return [...days].map(([key, list]) => ({ key, label: labelOf(list[0]!.date), changes: list }));
}

const isNote = (path: string | null) => path !== null && /\.md$/i.test(path);

/** Whether a change can be undone: it touched a note, and there is something before it. */
export const touchesNotes = ({ parent, files }: CommitDetail): boolean => parent !== null && files.some((file) => isNote(file.path) || isNote(file.previous));

/** The note to open from a change: the one it left there, when it is only one. */
export function noteOf({ files }: CommitDetail): string | null {
  const notes = files.filter((file) => isNote(file.path) && file.status !== "removed");
  return notes.length === 1 ? notes[0]!.path : null;
}
