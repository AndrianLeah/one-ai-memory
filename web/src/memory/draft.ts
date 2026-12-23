/**
 * What the owner was writing when the page went away without asking (the session ended, or the page broke), or
 * when a save was refused. It waits in the tab's own storage, until its note is opened again or the tab is
 * closed: one draft for each note. When there is one, and when not, is said in writing.ts.
 */

import type { Editing } from "./editing.ts";
import type { RuleDraft } from "./rule.ts";

export type Draft = {
  path: string;
  /** Its note can't be opened, and the owner was told: they are not sent back to it. */
  told?: boolean;
} & ({ editing: Editing; rule?: undefined } | { rule: RuleDraft; editing?: undefined });

const KEY = "one-ai-memory:drafts";

export type TabStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
/** Read when it is used, inside a try: a browser told to keep nothing refuses even to name it. */
const tab = () => sessionStorage;

/** The drafts there are, the last one kept at the end. */
function drafts(storage?: TabStorage): Draft[] {
  try {
    const kept = JSON.parse((storage ?? tab()).getItem(KEY) ?? "[]") as Array<Draft | null>;
    return kept.filter((draft): draft is Draft => typeof draft?.path === "string" && !!(draft.editing ?? draft.rule));
  } catch {
    return [];
  }
}

function put(kept: Draft[], storage?: TabStorage): void {
  try {
    if (kept.length) (storage ?? tab()).setItem(KEY, JSON.stringify(kept));
    else (storage ?? tab()).removeItem(KEY);
  } catch {
    // No room, or no storage: there is no other place for them.
  }
}

const without = (path: string, storage?: TabStorage) => drafts(storage).filter((draft) => draft.path !== path);

/** Keeps it in place of the one its note had. */
export const keepDraft = (draft: Draft, storage?: TabStorage): void => put([...without(draft.path, storage), draft], storage);
export const dropDraft = (path: string, storage?: TabStorage): void => put(without(path, storage), storage);
export const draftOf = (path: string, storage?: TabStorage): Draft | null => drafts(storage).find((draft) => draft.path === path) ?? null;

/** The draft to go back to when the interface opens: the last one whose note can be opened, as far as we know. */
export const draftToOpen = (storage?: TabStorage): Draft | null => drafts(storage).findLast((draft) => !draft.told) ?? null;
