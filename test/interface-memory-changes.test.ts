/** The Activity page's list: a first page that is read again, older ones added under it, and what can be undone. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Change, CommitDetail } from "../src/api-types.ts";
import { appEn } from "../web/src/i18n/messages/app.en.ts";
import { byDay, NOTHING_LISTED, noteOf, olderPage, touchesNotes, withNewest, withOlder } from "../web/src/memory/changes.ts";

/** Changes c<from> down to c<to>, newest first. */
const commits = (from: number, to: number): Change[] =>
  Array.from({ length: from - to + 1 }, (_, i) => ({ sha: `c${from - i}`, date: "2026-12-20T10:00:00Z", subject: "s", label: "Claude", client: "claude", sensitive: false }));
const shas = (list: { commits: Change[] }) => list.commits.map((change) => change.sha);
const first = (from: number) => withNewest(NOTHING_LISTED, { commits: commits(from, from - 2), more: true });

describe("the list of changes", () => {
  it("adds an older page once, even if the pages moved since the first was read", () => {
    const list = first(10); // c10 c9 c8
    assert.equal(olderPage(list, 3), 2);
    // A new change moved every page by one: page 2 starts again with c8.
    const after = withOlder(list, { commits: commits(8, 6), more: true }, "c8");
    assert.deepEqual(shas(after), ["c10", "c9", "c8", "c7", "c6"]);
    assert.equal(olderPage(after, 3), 2, "the page with what follows c6");
    assert.deepEqual(shas(withOlder(after, { commits: commits(8, 6), more: false }, "c6")), shas(after));
  });

  it("keeps the older pages open when the first is read again", () => {
    const open = withOlder(first(10), { commits: commits(7, 5), more: true }, "c8");
    const after = withNewest(open, { commits: commits(12, 10), more: true });
    assert.deepEqual(shas(after), ["c12", "c11", "c10", "c9", "c8", "c7", "c6", "c5"]);
    assert.equal(after.more, true);
    const end = withOlder(after, { commits: commits(4, 3), more: false }, "c5");
    assert.equal(withNewest(end, { commits: commits(13, 11), more: true }).more, false, "the end was reached already");
  });

  it("starts again when so much changed that the two don't touch, and drops an older page asked before", () => {
    const after = withNewest(first(10), { commits: commits(30, 28), more: true });
    assert.deepEqual(shas(after), ["c30", "c29", "c28"]);
    assert.deepEqual(withOlder(after, { commits: commits(7, 5), more: true }, "c8"), after);
  });

  it("is empty for a memory with no changes yet", () => {
    const none = withNewest(NOTHING_LISTED, { commits: [], more: false });
    assert.deepEqual([shas(none), none.more], [[], false]);
  });

  it("goes by the owner's days, with today and yesterday by name", () => {
    const now = new Date(2026, 11, 20, 0, 30).getTime();
    const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
    const [a, b, c, d] = commits(4, 1);
    const days = byDay([{ ...a!, date: at(20, 0) }, { ...b!, date: at(19, 23) }, { ...c!, date: at(19, 1) }, { ...d!, date: at(3, 9) }], now);
    assert.deepEqual(days.map((day) => [day.label, day.changes.length]), [
      [appEn["app.activity.today"], 1],
      [appEn["app.activity.yesterday"], 2],
      ["Dec 3", 1],
    ]);
  });
});

describe("a change", () => {
  const detail = (...files: Array<[path: string, status: string]>): CommitDetail => ({
    ...commits(1, 1)[0]!,
    parent: "c0",
    files: files.map(([path, status]) => ({ path, status, previous: null, patch: null })),
  });

  it("can be undone when it touched a note: the server refuses any other", () => {
    assert.equal(touchesNotes(detail(["a.md", "modified"])), true);
    assert.equal(touchesNotes(detail(["README.txt", "added"], ["a.md", "removed"])), true);
    assert.equal(touchesNotes(detail([".github/workflows/x.yml", "added"])), false);
    assert.equal(touchesNotes({ ...detail(["a.md", "added"]), parent: null }), false, "nothing came before the first one");
  });

  it("leads to its note when there is one to open", () => {
    assert.equal(noteOf(detail(["a.md", "modified"], ["b.png", "added"])), "a.md");
    assert.equal(noteOf(detail(["a.md", "removed"])), null);
    assert.equal(noteOf(detail(["a.md", "modified"], ["b.md", "added"])), null);
  });
});
