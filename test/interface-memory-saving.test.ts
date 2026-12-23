/** Our changes to a note, one behind the other, and what a save does when the note is another one by now. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { MemoryFile } from "../src/api-types.ts";
import { ApiError } from "../web/src/api/client.ts";
import { type Editing, startEditing } from "../web/src/memory/editing.ts";
import { createNoteQueue, type NoteChange, NotSent } from "../web/src/memory/queue.ts";
import type { RuleDraft } from "../web/src/memory/rule.ts";
import { deleteNote, NoteChanged, openEditor, type RuleRequest, saveNote, saveRule } from "../web/src/memory/saving.ts";
import { createWriting } from "../web/src/memory/writing.ts";

const PATH = "projects/site.md";
const CONTENT = "# Site\n\n## Project rules\n\n- Use pnpm.\n- Be brief.\n- Use tabs.\n";
const note = (content = CONTENT, version = "v1"): MemoryFile => ({ path: PATH, content, version, protected: false });
const settled = () => new Promise<void>((resolve) => setTimeout(resolve));
const conflict = () => new ApiError(409, "The note changed", { conflict: true });

/** A queue whose changes the test answers by hand. */
function world() {
  const queue = createNoteQueue();
  const sent: string[] = [];
  const answers: Array<{ land: (version: string) => Promise<void>; refuse: () => Promise<void> }> = [];
  const ask = (kind: NoteChange<never>["kind"], version: string, { undo = false, path = PATH } = {}) => {
    const answer = queue.ask({
      kind,
      path,
      version,
      undo,
      send: (on) => {
        sent.push(`${kind} ${on}`);
        return new Promise<{ version: string }>((resolve, reject) => {
          answers.push({ land: (left) => (resolve({ version: left }), settled()), refuse: () => (reject(conflict()), settled()) });
        });
      },
    });
    answer.catch(() => undefined);
    return answer;
  };
  return { queue, sent, answers, ask };
}

describe("our changes to a note", () => {
  it("wait for the one before: a rule saved behind a tick goes on the version the tick left", async () => {
    const { sent, answers, ask } = world();
    void ask("tick", "v1");
    void ask("rule", "v1");
    await settled();
    assert.deepEqual(sent, ["tick v1"]);
    await answers[0]!.land("v2");
    assert.deepEqual(sent, ["tick v1", "rule v2"]);
  });

  it("go on without a tick that was refused, except for the ticks behind it", async () => {
    const { sent, answers, ask } = world();
    void ask("tick", "v1");
    const second = ask("tick", "v1");
    void ask("rule", "v1");
    await settled();
    await answers[0]!.refuse();
    await assert.rejects(second, NotSent);
    assert.deepEqual(sent, ["tick v1", "rule v1"]);
  });

  it("are not sent on the version a rule left, where the lines are others", async () => {
    const { sent, answers, ask } = world();
    void ask("rule", "v1");
    void ask("tick", "v1");
    await settled();
    await answers[0]!.land("v2");
    assert.deepEqual(sent, ["rule v1", "tick v1"], "the server refuses it, and says why");
  });

  it("never take a whole text to a version it was not written on", async () => {
    const { sent, answers, ask } = world();
    void ask("tick", "v1");
    void ask("text", "v1");
    await settled();
    await answers[0]!.land("v2");
    assert.deepEqual(sent, ["tick v1", "text v1"]);
  });

  it("don't wait for those of another note", async () => {
    const { sent, ask } = world();
    void ask("tick", "v1");
    void ask("rule", "w1", { path: "context.md" });
    await settled();
    assert.deepEqual(sent, ["tick v1", "rule w1"]);
  });

  it("are all in the note once none is on its way", async () => {
    const { queue, answers, ask } = world();
    assert.equal(queue.behind(PATH, "v1"), null);
    void ask("tick", "v1");
    void ask("tick", "v1");
    let over = false;
    void queue.behind(PATH, "v1")!.then(() => (over = true));
    await settled();
    await answers[0]!.land("v2");
    assert.equal(over, false);
    await answers[1]!.land("v3");
    assert.equal(over, true);
    assert.equal(queue.behind(PATH, "v3"), null);
    assert.ok(queue.behind(PATH, "v1"), "the page hasn't read them yet");
  });
});

describe("the editor, asked for while a change of ours is on its way", () => {
  it("opens on the note with that change in it", async () => {
    const { queue, answers, ask } = world();
    const writing = createWriting({ path: PATH, edit: false });
    void ask("tick", "v1");
    const opened = openEditor(note(), { writing, queue, read: async () => note("ticked\n", "v2") });
    await settled();
    assert.equal(writing.form(), null, "text typed now would undo the tick");
    await answers[0]!.land("v2");
    await opened;
    assert.deepEqual(writing.editing(), startEditing(note("ticked\n", "v2")));
  });

  it("opens at once when there is none", async () => {
    const writing = createWriting({ path: PATH, edit: false });
    const opened = openEditor(note(), { writing, queue: createNoteQueue(), read: () => assert.fail("nothing to read") });
    assert.equal(writing.editing()?.base.version, "v1");
    await opened;
  });
});

describe("saving the whole note", () => {
  const editing: Editing = { ...startEditing(note()), text: "mine\n" };
  const refusing = async () => Promise.reject(conflict());

  it("says what the note is now when it is not the one the text started from", async () => {
    const now = note("by an assistant\n", "v2");
    await assert.rejects(saveNote(editing, { put: refusing, read: async () => now }), (error) => error instanceof NoteChanged && error.now === now);
    await assert.rejects(saveNote(editing, { put: refusing, read: async () => null }), (error) => error instanceof NoteChanged && error.now === null);
  });

  it("is done when the note says just that: an earlier save landed, and its answer got lost", async () => {
    assert.deepEqual(await saveNote(editing, { put: refusing, read: async () => note("mine\n", "v2") }), { version: "v2" });
  });

  it("goes on the version the owner was told of", async () => {
    const put = async (version: string) => ({ version: `after ${version}` });
    assert.deepEqual(await saveNote({ ...editing, over: "v2" }, { put, read: async () => null }), { version: "after v2" });
  });

  it("leaves any other failure as it is", async () => {
    const error = new ApiError(502, "No answer", {});
    await assert.rejects(saveNote(editing, { put: () => Promise.reject(error), read: () => assert.fail("nothing to read") }), error);
  });

  it("deletes the note, also when somebody did meanwhile, but not another version of it", async () => {
    const missing = async () => Promise.reject(new ApiError(404, "This note does not exist", {}));
    assert.equal(await deleteNote(editing, { remove: missing, read: () => assert.fail("nothing to read") }), true);
    assert.equal(await deleteNote(editing, { remove: refusing, read: async () => null }), true, "gone between the two");
    await assert.rejects(deleteNote(editing, { remove: refusing, read: async () => note("new\n", "v2") }), NoteChanged);
  });
});

describe("saving a rule", () => {
  const SAVED = { version: "saved", content: "the note as the server saved it" };
  const draft = (over: Partial<RuleDraft> = {}): RuleDraft => ({ was: "Be brief.", group: "Project rules", rule: " Be very brief. ", when: "", why: "", ...over });
  /** Saves on a server that has `now`, and refuses every other version. */
  const save = async (now: MemoryFile | null, { op = "save", place = "line:5", rule = draft(), file = note() }: { op?: "save" | "remove"; place?: string; rule?: RuleDraft; file?: MemoryFile } = {}) => {
    const sent: RuleRequest[] = [];
    const post = async (change: RuleRequest) => {
      sent.push(change);
      if (!now) throw new ApiError(404, "This note does not exist", {});
      if (change.version !== now?.version) throw conflict();
      return SAVED;
    };
    const answer = await saveRule(op, { place, file }, rule, { post, read: async () => now }).catch((error: Error) => error);
    return { answer, sent: sent.map(({ op: what, line, group, rule: text, version }) => [what, version, line, group, text]) };
  };
  const above = note(CONTENT.replace("- Use pnpm.\n", "- Use pnpm.\n- New.\n"), "v2");

  it("goes to its line", async () => {
    assert.deepEqual((await save(note())).sent, [["change", "v1", 5, "Project rules", "Be very brief."]]);
    assert.deepEqual((await save(note(), { op: "remove" })).sent, [["remove", "v1", 5, "Project rules", "Be very brief."]]);
  });

  it("follows its rule in a note that changed elsewhere", async () => {
    assert.deepEqual((await save(above)).sent.at(-1), ["change", "v2", 6, "Project rules", "Be very brief."]);
    assert.deepEqual((await save(above, { op: "remove" })).sent.at(-1), ["remove", "v2", 6, "Project rules", "Be very brief."]);
    assert.deepEqual((await save(above, { place: "add:Project rules", rule: draft({ was: null }) })).sent.at(-1), ["add", "v2", null, "Project rules", "Be very brief."]);
  });

  it("is refused, with the note as it is now, when that rule is not there as it was", async () => {
    const now = note(CONTENT.replace("Be brief.", "Be brief, always."), "v2");
    const { answer, sent } = await save(now);
    assert.ok(answer instanceof NoteChanged && answer.now === now);
    assert.equal(sent.length, 1, "nothing goes over the other change");
    assert.equal(((await save(null)).answer as ApiError).status, 404, "a note that is gone: the server says so");
  });

  it("is deleted only with what the owner saw under it", async () => {
    const before = note(`${CONTENT}  - Not in Makefiles.\n`);
    const place = { op: "remove", place: "line:6", file: before, rule: draft({ was: "Use tabs." }) } as const;
    const elsewhere = note(`# Site, renamed\n${before.content.slice("# Site\n".length).replace("- Use pnpm.\n", "")}`, "v2");
    assert.deepEqual((await save(elsewhere, place)).sent.at(-1), ["remove", "v2", 5, "Project rules", "Be very brief."]);
    for (const content of [`${before.content}  - Nor on Fridays.\n`, before.content.replace("Not in Makefiles", "Not in YAML")]) {
      const now = note(content, "v2");
      const { answer, sent } = await save(now, place);
      assert.ok(answer instanceof NoteChanged && answer.now === now, content);
      assert.equal(sent.length, 1);
      assert.deepEqual((await save(now, { ...place, op: "save" })).answer, SAVED, "its own text can change: what is under it stays");
    }
  });

  it("is never added twice", async () => {
    const has = note(`${CONTENT}- Be very brief.\n`, "v2");
    const { answer, sent } = await save(has, { place: "add:Project rules", rule: draft({ was: null }) });
    assert.deepEqual([answer, sent.length], [has, 1]);
  });

  it("changes the one an earlier save left, when its answer got lost and the owner wrote on", async () => {
    const has = note(`${CONTENT}- Be short.\n`, "v2");
    const more = { was: null, sent: ["Be terse.", "Be short."] };
    assert.deepEqual((await save(has, { place: "add:Project rules", rule: draft(more) })).sent.at(-1), ["change", "v2", 7, "Project rules", "Be very brief."]);
    assert.deepEqual((await save(has, { rule: draft({ ...more, was: "Gone." }) })).sent.at(-1), ["change", "v2", 7, "Project rules", "Be very brief."]);
    assert.deepEqual((await save(above, { place: "add:Project rules", rule: draft(more) })).sent.at(-1), ["add", "v2", null, "Project rules", "Be very brief."], "it never landed");
  });
});
