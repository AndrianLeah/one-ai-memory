/**
 * The memory's commit messages: a line that says why, then who made the change ("via: <name> · <app>")
 * and whether the sensitive-data check was put aside. Every writer composes them here, and the
 * activity, the history and the settings read them back here.
 */

import type { Change } from "./api-types.ts";
import type { CommitInfo } from "./store.ts";
import { oneLine, splitLines } from "./text.ts";

const VIA = "via: ";
const SEPARATOR = " · ";
const SENSITIVE_TRAILER = "Sensitive-data check";

/** What a commit says when text that looks sensitive was saved anyway. */
export const sensitiveTrailer = {
  byAssistant: (kind: string) => `${SENSITIVE_TRAILER} overridden at the user's request: ${kind}`,
  byOwner: (kind: string) => `${SENSITIVE_TRAILER} overridden by the owner: ${kind}`,
  disabled: (kind: string) => `${SENSITIVE_TRAILER} disabled in settings: ${kind}`,
};

/** Who writes: the connection's name and its app, or the owner and "web". The separator can't be part of either. */
export interface Writer {
  label: string;
  client: string;
}

export function commitMessage(reason: string, by: Writer, ...trailers: Array<string | null | undefined>): string {
  const [label, client] = [by.label, by.client].map((name) => oneLine(name, 60).replaceAll(SEPARATOR, " - "));
  return [`${oneLine(reason, 100)}\n`, `${VIA}${label}${SEPARATOR}${client}`, ...trailers.filter(Boolean)].join("\n");
}

/** Who made a commit, as its message says ("Claude lavoro · Claude"), else its author. */
export const viaOf = (commit: CommitInfo): string =>
  splitLines(commit.message)
    .slice(1)
    .find((line) => line.startsWith(VIA))
    ?.slice(VIA.length) || commit.author;

export function describeCommit(commit: CommitInfo): Change {
  const [subject = "", ...rest] = splitLines(commit.message);
  const via = viaOf(commit);
  // Names saved by earlier versions may hold the separator: the app is what follows the last one.
  const cut = via.lastIndexOf(SEPARATOR);
  return {
    sha: commit.sha,
    date: commit.date,
    subject,
    label: (cut < 0 ? via : via.slice(0, cut)) || commit.author,
    client: cut < 0 ? "" : via.slice(cut + SEPARATOR.length),
    sensitive: rest.some((line) => line.startsWith(SENSITIVE_TRAILER)),
  };
}
