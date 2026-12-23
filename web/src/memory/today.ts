/** What Today says: since when things are new, what needs care, and how much a chat starts from. Pure: Node tests it. */

import type { HealthIssue } from "../../../src/api-types.ts";
import { getLang, t, tn } from "../i18n/translate.ts";
import { aboutTokens } from "../size.ts";

const LAST_VISIT = "one-ai-memory:last-visit";
const VISIT_START = "one-ai-memory:visit-start";
const LAST_SEEN = "one-ai-memory:last-seen";
const HOUR = 3_600_000;

/**
 * When the visit before this one ended; null at the first. A visit lasts until an hour without opening
 * Today: "since your last visit" stays put while you work.
 */
export function lastVisit(storage: Pick<Storage, "getItem" | "setItem"> = localStorage, now = Date.now()): string | null {
  const started = Number(storage.getItem(VISIT_START)) || 0;
  const seen = Number(storage.getItem(LAST_SEEN)) || 0;
  if (now - seen > HOUR) {
    if (started) storage.setItem(LAST_VISIT, new Date(seen || started).toISOString());
    storage.setItem(VISIT_START, String(now));
  }
  storage.setItem(LAST_SEEN, String(now));
  return storage.getItem(LAST_VISIT);
}

/** What needs care, in words. `titleOf`: a note's name as the library shows it. */
export function issueText(issue: HealthIssue, titleOf: (path: string) => string): string {
  switch (issue.kind) {
    case "contextLarge":
      return t("app.health.contextLarge", { percent: issue.percent });
    case "indexFull":
      return t("app.health.indexFull", { count: issue.count, limit: issue.limit });
    case "noteLarge":
      return t("app.health.noteLarge", { title: titleOf(issue.path), kb: issue.kb });
    case "noSummary":
      return t("app.health.noSummary", { title: titleOf(issue.path) });
    case "stale":
      return t("app.health.stale", { title: titleOf(issue.path), days: issue.days });
    case "untitled":
      return tn("app.health.untitled", issue.count, { title: titleOf(issue.path) });
    case "brokenLink":
      return t("app.health.brokenLink", { title: titleOf(issue.path), target: issue.target });
  }
}

/** What every chat starts by reading, in tokens and in kilobytes, as the language writes numbers. */
export const contextBudget = (bytes: number): { tokens: string; size: string } => ({
  tokens: aboutTokens(bytes),
  size: new Intl.NumberFormat(getLang(), { maximumFractionDigits: 0 }).format(bytes / 1024),
});
