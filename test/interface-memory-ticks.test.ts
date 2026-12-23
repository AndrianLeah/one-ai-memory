/** Steps ticked from Today and from a note's page: one request at a time for each note, on the version the last one left. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { MemoryFile, Today } from "../src/api-types.ts";
import { ApiError } from "../web/src/api/client.ts";
import { createNoteQueue } from "../web/src/memory/queue.ts";
import { createTicks, fileAfter, type Tick, todayAfter } from "../web/src/memory/ticks.ts";

const settled = () => new Promise<void>((resolve) => setTimeout(resolve));

/** Ticks whose requests the test answers by hand. `now`: the note as a new read finds it. */
function world({ now = null, queue = createNoteQueue() }: { now?: MemoryFile | null; queue?: ReturnType<typeof createNoteQueue> } = {}) {
  const sent: Tick[] = [];
  const answers: Array<{ resolve: (version: string) => Promise<void>; refuse: (message: string, conflict?: boolean) => Promise<void> }> = [];
  const saved: Array<[Tick, string]> = [];
  const failures: string[] = [];
  const ticks = createTicks({
    send: (tick) => {
      sent.push(tick);
      return new Promise((resolve, reject) => {
        answers.push({
          resolve: (version) => (resolve({ version }), settled()),
          refuse: (message, conflict = false) => (reject(conflict ? new ApiError(409, message, { conflict }) : new Error(message)), settled()),
        });
      });
    },
    read: async () => now,
    saved: (tick, version) => saved.push([tick, version]),
    failed: (error) => failures.push(error.message),
    changed: () => undefined,
  }, queue);
  return { ticks, sent, answers, saved, failures };
}
const step = (line: number, version = "v1", done = true, path = "projects/a.md"): Tick => ({ path, version, line, text: `step ${line}`, done });

describe("ticking steps", () => {
  it("shows what was asked while the request is on its way, and the note after it", async () => {
    const { ticks, answers, saved } = world();
    assert.equal(ticks.asked(step(3)), undefined);
    const going = ticks.tick(step(3));
    assert.equal(ticks.asked(step(3)), true);
    assert.equal(ticks.asked({ ...step(3), path: "projects/b.md" }), undefined);
    assert.equal(ticks.asked({ ...step(3), text: "another" }), undefined, "a rule saved meanwhile moved the lines");
    assert.equal(ticks.asked({ ...step(5) , text: "step 3" }), true, "and the mark goes with its step");
    await settled();
    await answers[0]!.resolve("v2");
    assert.ok(await going);
    assert.deepEqual(saved, [[step(3), "v2"]]);
    assert.equal(ticks.asked(step(3)), undefined, "from here the note says it");
  });

  it("puts a refused box back, and says why once", async () => {
    const { ticks, answers, failures } = world();
    const going = ticks.tick(step(3));
    await settled();
    await answers[0]!.refuse("no answer");
    assert.equal(await going, null);
    assert.equal(ticks.asked(step(3)), undefined);
    assert.deepEqual(failures, ["no answer"]);
  });

  it("sends the second of two quick ticks after the first, on the version it left", async () => {
    const { ticks, sent, answers } = world();
    void ticks.tick(step(3));
    const second = ticks.tick(step(4));
    await settled();
    assert.equal(sent.length, 1, "one at a time");
    assert.equal(ticks.asked(step(4)), true, "but both boxes are ticked");
    await answers[0]!.resolve("v2");
    assert.deepEqual(sent[1], step(4, "v2"));
    await answers[1]!.resolve("v3");
    assert.ok(await second);
  });

  it("doesn't wait for another note", async () => {
    const { ticks, sent } = world();
    void ticks.tick(step(3));
    void ticks.tick(step(3, "w1", true, "projects/b.md"));
    await settled();
    assert.deepEqual(sent.map((tick) => tick.version), ["v1", "w1"]);
  });

  it("doesn't send what was waiting behind a refused one: the note is not what they were asked on", async () => {
    const { ticks, sent, answers, failures } = world();
    void ticks.tick(step(3));
    const second = ticks.tick(step(4));
    await settled();
    await answers[0]!.refuse("the note changed");
    assert.equal(await second, null);
    assert.equal(sent.length, 1);
    assert.equal(ticks.asked(step(4)), undefined);
    assert.deepEqual(failures, ["the note changed"], "said once");
    void ticks.tick(step(4, "v7"));
    await settled();
    assert.equal(sent[1]!.version, "v7", "the next one starts from the note as it was read again");
  });

  it("keeps the last word on a box pressed twice", async () => {
    const { ticks, answers, sent } = world();
    void ticks.tick(step(3));
    void ticks.tick(step(3, "v1", false));
    await settled();
    await answers[0]!.resolve("v2");
    assert.equal(ticks.asked(step(3)), false);
    assert.deepEqual(sent[1], step(3, "v2", false));
    await answers[1]!.resolve("v3");
    assert.equal(ticks.asked(step(3)), undefined);
  });

  it("takes a tick back on the note as our later ticks left it", async () => {
    const { ticks, sent, answers } = world();
    const first = ticks.tick(step(3));
    await settled();
    await answers[0]!.resolve("v2");
    void ticks.tick(step(4, "v2"));
    await settled();
    await answers[1]!.resolve("v3");
    const undo = await first;
    void undo!();
    await settled();
    assert.deepEqual(sent[2], step(3, "v3", false));
  });

  it("takes a tick back on its own version once the note went on without us, so the server can refuse", async () => {
    const { ticks, sent, answers } = world();
    const first = ticks.tick(step(3));
    await settled();
    await answers[0]!.resolve("v2");
    void ticks.tick(step(8, "v9"));
    await settled();
    await answers[1]!.resolve("v10");
    void (await first)!();
    await settled();
    assert.equal(sent[2]!.version, "v2");
  });
});

describe("ticking a step of a note that changed meanwhile", () => {
  const changed = (content: string): MemoryFile => ({ path: "projects/a.md", content, version: "v7", protected: false });
  const at = (line: number, version: string, text: string, done = true): Tick => ({ ...step(line, version, done), text });

  it("ticks the same step where it is by now, and takes it back there", async () => {
    const { ticks, sent, answers, saved, failures } = world({ now: changed("# A\n\n- [ ] new\n- [ ] step 9\n- [ ] **step** 3\n") });
    const going = ticks.tick(step(3));
    await settled();
    await answers[0]!.refuse("the note changed", true);
    assert.deepEqual(sent[1], at(4, "v7", "step 3"));
    await answers[1]!.resolve("v8");
    assert.deepEqual([saved, failures], [[[at(4, "v7", "step 3"), "v8"]], []]);
    void (await going)!();
    await settled();
    assert.deepEqual(sent[2], at(4, "v8", "step 3", false));
  });

  it("never sends the line of the old note on the new one", async () => {
    const { ticks, sent, answers } = world({ now: changed("- [ ] new\n- [ ] step 3\n- [ ] step 4\n") });
    void ticks.tick(step(3));
    void ticks.tick(step(4));
    await settled();
    await answers[0]!.refuse("the note changed", true);
    await answers[1]!.resolve("v8");
    assert.deepEqual(sent[2], step(4), "on the version it was asked on: the server refuses it, and it is looked for too");
    // One asked on the note as it was read, or as our tick left it, has its line there.
    void ticks.tick(at(0, "v7", "new"));
    await answers[2]!.refuse("the note changed", true);
    assert.deepEqual(sent[3], at(2, "v7", "step 4"));
    await answers[3]!.resolve("v9");
    assert.deepEqual(sent[4], at(0, "v9", "new"));
  });

  it("goes after a rule of ours that is being saved", async () => {
    const queue = createNoteQueue();
    const { ticks, sent, answers, failures } = world({ queue, now: { ...changed("- rule\n- new rule\n\n\n- [ ] step 3\n"), version: "v2" } });
    void queue.ask({ kind: "rule", path: "projects/a.md", version: "v1", send: async () => ({ version: "v2" }) });
    const going = ticks.tick(step(3));
    await settled();
    await answers[0]!.refuse("the note changed", true);
    assert.deepEqual(sent[1], at(4, "v2", "step 3"));
    await answers[1]!.resolve("v3");
    assert.ok(await going);
    assert.deepEqual(failures, []);
  });

  it("believes the server, not the note it read, when the step looks as wanted already", async () => {
    const { ticks, sent, answers, failures } = world({ now: changed("- [x] step 3\n") });
    const going = ticks.tick(step(3));
    await settled();
    await answers[0]!.refuse("the note changed", true);
    assert.deepEqual(sent[1], at(0, "v7", "step 3"));
    await answers[1]!.refuse("what was read was old", true);
    assert.deepEqual([await going, failures], [null, ["what was read was old"]]);
  });

  it("knows two steps with the same words by their lines, and never takes one for the other", async () => {
    const { ticks, sent, answers, failures } = world({ now: changed("- [ ] Server\n  - [ ] Write tests\n") });
    const twin = (line: number) => at(line, "v1", "");
    const going = ticks.tick(twin(3));
    assert.deepEqual([ticks.asked(twin(3)), ticks.asked(twin(5)), ticks.asked(at(3, "v1", "other"))], [true, undefined, undefined]);
    await settled();
    await answers[0]!.refuse("the note changed", true);
    assert.equal(await going, null);
    assert.deepEqual([sent.length, failures], [1, ["the note changed"]]);
  });

  it("says that ticks are on their way until the last is over", async () => {
    const { ticks, answers } = world();
    assert.equal(ticks.busy(), false);
    void ticks.tick(step(3));
    void ticks.tick(step(4));
    await settled();
    await answers[0]!.resolve("v2");
    assert.equal(ticks.busy(), true);
    await answers[1]!.resolve("v3");
    assert.equal(ticks.busy(), false);
  });

  it("is refused when the step is gone, or there are two, or the note is gone", async () => {
    for (const now of [changed("- [ ] step 33\n- [ ] \n"), changed("- [ ] step 4\n```\n- [ ] step 3\n```\n"), changed("- [ ] step 3\n- [x] step 3\n"), null]) {
      const { ticks, sent, answers, failures } = world({ now });
      const going = ticks.tick(step(3));
      await settled();
      await answers[0]!.refuse("the note changed", true);
      assert.equal(await going, null);
      assert.deepEqual([sent.length, failures], [1, ["the note changed"]]);
    }
  });
});

describe("what the page has after a tick, before it is read again", () => {
  it("is the note with that step ticked, at its new version", () => {
    const file: MemoryFile = { path: "projects/a.md", content: "# A\r\n\r\n- [ ] one\r\n- [ ] two\r\n", version: "v1", protected: false };
    assert.deepEqual(fileAfter(file, step(3), "v2"), { ...file, content: "# A\r\n\r\n- [ ] one\r\n- [x] two\r\n", version: "v2" });
    assert.deepEqual(fileAfter({ ...file, version: "v5" }, step(3), "v2"), { ...file, version: "v5" }, "a note read after another change is left alone");
  });

  it("is Today without the step, at the note's new version", () => {
    const project = { path: "projects/a.md", version: "v1", title: "A", status: null, summary: null, updated: null, open: 4, next: [{ line: 3, text: "one" }, { line: 4, text: "two" }] };
    const other = { ...project, path: "projects/b.md" };
    const today: Today = { proposals: 0, contextBytes: 0, contextPercent: 0, issues: [], projects: [project, other] };
    assert.deepEqual(todayAfter(today, step(3), "v2").projects, [{ ...project, version: "v2", open: 3, next: [{ line: 4, text: "two" }] }, other]);
    assert.deepEqual(todayAfter(today, step(9, "v1", false), "v2").projects[0], { ...project, version: "v2" }, "a step open again comes back with the next read");
  });
});
