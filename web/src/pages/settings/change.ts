/** What Settings asks the server to change. No React here: Node tests it. */

import type { SemanticStatus, SettingsChange } from "../../../../src/api-types.ts";

/**
 * Only the setting that was touched. The protected paths are changed one by one, never sent as a list:
 * the one on screen may be older than a protection added from another device.
 */
export type Change = Omit<SettingsChange, "protectedPaths">;

/** Saves one change at a time: the server reads the settings and writes them back, so of two at once it could keep one. */
export function inTurn<A, R>(send: (change: A) => Promise<R>): (change: A) => Promise<R> {
  let last: Promise<unknown> = Promise.resolve();
  return (change) => {
    const next = last.then(() => send(change));
    last = next.catch(() => undefined);
    return next;
  };
}

/** Protects the path that was typed, and says how the field is left: a refused path stays there, to be corrected. */
export async function sendPath(typed: string, protect: (path: string) => Promise<boolean>): Promise<{ open: boolean; typed: string }> {
  const path = typed.trim();
  if (path && !(await protect(path))) return { open: true, typed };
  return { open: false, typed: "" };
}

/**
 * The next step of filling the index, shortly after a status that asks for one; what it gives is shown
 * unless the call was taken back meanwhile. One that fails is left there: a later visit goes on from it.
 * A status that changes while a step is on its way waits for that step: two at once would do the same work.
 */
export function createFiller(fill: () => Promise<SemanticStatus>, wait = 300) {
  let pending: Promise<SemanticStatus> | undefined;
  return (status: SemanticStatus | undefined, show: (next: SemanticStatus) => void): (() => void) | undefined => {
    if (!status || !goesOn(status)) return;
    let stopped = false;
    const timer = setTimeout(() => {
      pending ??= fill().finally(() => (pending = undefined));
      pending
        .then((next) => !stopped && show(next))
        .catch(() => undefined);
    }, wait);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  };
}

/** Whether the index has a next step to ask for. One that failed is not asked for again and again: a later visit goes on from there. */
export const goesOn = (index: SemanticStatus): boolean => index.state === "filling" && !index.error;
