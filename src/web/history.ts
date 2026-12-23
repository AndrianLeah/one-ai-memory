/** Activity: every change to the memory, and undoing one. */

import { describeCommit } from "../commits.ts";
import { HttpError } from "../errors.ts";
import { numberIn } from "../http.ts";
import { t } from "../i18n.ts";
import type { NoteChange } from "../store.ts";
import { oneLine, splitLines } from "../text.ts";
import { commitId, type Handlers } from "./request.ts";

/** How many changes a page of the activity holds. */
const PAGE = 30;

export const historyRoutes = {
  "GET /api/activity": async ({ memory, query }) => {
    const store = await memory.store();
    const commits = (await store.history(undefined, PAGE, numberIn(query, "page", { min: 1, max: 100_000, fallback: 1 }))).map(describeCommit);
    return { commits, more: commits.length === PAGE };
  },

  "GET /api/commit": async ({ memory, query }) => {
    const detail = await (await memory.store()).commit(commitId(query.get("sha")));
    return { ...describeCommit(detail), parent: detail.parent, files: detail.files };
  },

  /**
   * Undo one change: every note it touched goes back to how it was before, in one commit. Refused,
   * with nothing written, when one of them changed since.
   */
  "POST /api/revert": async (web) => {
    const { sha } = await web.body();
    const store = await web.memory.store();
    const detail = await store.commit(commitId(sha));
    const { parent } = detail;
    const touched = detail.files
      .flatMap(({ path, status, previous }) => (status === "renamed" && previous ? [path, previous] : [path]))
      .filter((path) => /\.md$/i.test(path));
    if (!parent || !touched.length) throw new HttpError(400, "cannotRevert");
    const changes: NoteChange[] = [];
    for (const path of touched) {
      const [after, before, current] = await Promise.all([store.readAt(path, detail.sha), store.readAt(path, parent), store.read(path)]);
      if ((current?.content ?? null) !== after) throw new HttpError(409, "changedSince", { conflict: true, path });
      if (before !== after) changes.push({ path, content: before, version: current?.version });
    }
    if (changes.length) {
      const { lang } = await web.memory.layout();
      await store.commitFiles(changes, web.commit(`${t(lang, "undo")}: ${oneLine(splitLines(detail.message)[0] ?? "", 80)}`));
    }
    return { paths: touched };
  },
} satisfies Partial<Handlers>;
