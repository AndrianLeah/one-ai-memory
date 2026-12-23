/** What the owner is writing on a note's page: which form is open, what a late answer may do to it, and when its text has a draft. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { MemoryFile } from "../src/api-types.ts";
import { type Draft, draftOf, draftToOpen, keepDraft } from "../web/src/memory/draft.ts";
import { textInBox, versionToSave } from "../web/src/memory/editing.ts";
import type { RuleDraft } from "../web/src/memory/rule.ts";
import { createWriting } from "../web/src/memory/writing.ts";

const PATH = "projects/site.md";
const CONTENT = "# Site\n\n## Project rules\n\n- Use pnpm.\n- Be brief.\n- Use tabs.\n\n## Next steps\n\n- [ ] First\n";
const note = (content = CONTENT, version = "v1"): MemoryFile => ({ path: PATH, content, version, protected: false });
const LONGER = `${CONTENT}more\n`;

function tab() {
  const kept = new Map<string, string>();
  return { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) };
}

/** A note's page that has read its note. */
function page({ file = note(), storage = tab(), edit = false }: { file?: MemoryFile | null; storage?: ReturnType<typeof tab>; edit?: boolean } = {}) {
  const writing = createWriting({ path: PATH, edit, storage });
  const leave = writing.enter();
  if (file) writing.read(file, "en");
  /** The number of the form that is open. */
  const id = () => writing.form()!.id;
  return { writing, storage, leave, id, draft: () => draftOf(PATH, storage) };
}
const typed = (text: string) => ({ rule: text });
const ruleDraft = (over: Partial<RuleDraft> = {}): Draft => ({ path: PATH, rule: { was: "Be brief.", group: "Project rules", rule: "Be very brief.", when: "always", why: "", ...over } });

describe("an answer that comes late", () => {
  it("closes only the form that asked", () => {
    const { writing, id } = page();
    writing.openRule("line:4", note());
    const deleted = id();
    writing.openRule("line:5", note());
    writing.write(id(), typed("Be very brief."));
    assert.equal(writing.close(deleted), false);
    assert.equal(writing.rule()?.rule, "Be very brief.");
  });

  it("closes only its own editor, also when the same note is open in another", () => {
    const { writing, id } = page();
    writing.openEditor(note());
    const first = id();
    writing.write(first, { text: LONGER });
    assert.equal(writing.save(first)?.text, LONGER);
    writing.discard();
    writing.openEditor(note());
    writing.write(id(), { text: "another\n" });
    assert.equal(writing.saved(first, LONGER, "v2"), "all");
    assert.equal(writing.editing()?.text, "another\n");
  });

  it("that a rule was not saved moves only its own form", () => {
    const { writing, id } = page();
    writing.openRule("line:5", note());
    const first = id();
    writing.openRule("line:4", note());
    writing.write(id(), typed("Typed."));
    const form = writing.form();
    assert.equal(writing.ruleGone(first, note("# Site\n", "v2"), "en"), false, "nothing of it is left to talk about");
    assert.equal(writing.form(), form);
  });

  it("that a rule was not saved says whether its text is still there", () => {
    const { writing, id } = page();
    const now = note(CONTENT.replace("Be brief.", "Be brief, always."), "v2");
    writing.openRule("line:5", note());
    assert.equal(writing.ruleGone(id(), now, "en"), false, "a deletion: the page shows the note");
    writing.openRule("line:5", note());
    writing.write(id(), typed("Be very brief."));
    assert.equal(writing.ruleGone(id(), now, "en"), true);
    assert.equal(writing.rule()?.rule, "Be very brief.");
  });

  it("opens the editor that was waiting, unless the owner opened or wrote something else", () => {
    const { writing, id } = page();
    writing.editorLater()(note(CONTENT, "v2"));
    assert.equal(writing.editing()?.base.version, "v2");
    writing.discard();
    const open = writing.editorLater();
    writing.openRule("line:4", note());
    open(note(CONTENT, "v3"));
    assert.equal(writing.form()?.kind, "rule");
    writing.close(id());
    writing.openRule("line:4", note());
    const later = writing.editorLater();
    writing.write(id(), typed("Typed meanwhile"));
    later(note(CONTENT, "v3"));
    assert.equal(writing.rule()?.rule, "Typed meanwhile");
  });
});

describe("a draft", () => {
  it("is there exactly while there is unsaved text and no form on the page", () => {
    const { writing, id, draft, leave } = page();
    writing.openRule("line:5", note());
    assert.equal(draft(), null);
    writing.write(id(), typed("Be very brief."));
    assert.equal(draft(), null, "the form holds it");
    leave();
    assert.equal(draft()?.rule?.rule, "Be very brief.");
    const back = writing.enter();
    assert.equal(draft(), null);
    writing.discard();
    back();
    assert.equal(draft(), null, "given up: nothing to keep");
  });

  it("is not kept of a form nobody wrote in", () => {
    const { writing, leave, draft } = page();
    writing.openEditor(note());
    leave();
    assert.equal(draft(), null);
  });

  it("doesn't outlive the rule that was saved after a refusal", () => {
    const { writing, id, draft, leave, storage } = page();
    writing.openRule("line:5", note());
    writing.write(id(), typed("Be very brief."));
    const now = note(CONTENT.replace("- Be brief.\n", ""), "v2");
    writing.ruleGone(id(), now, "en");
    const form = writing.form();
    assert.deepEqual([form?.kind === "rule" && form.place, writing.rule()?.was, writing.rule()?.rule], ["add:Project rules", null, "Be very brief."], "it goes on as a new rule");
    assert.equal(writing.close(id()), true);
    leave();
    assert.equal(draft(), null);
    assert.equal(draftToOpen(storage), null);
  });

  it("of another note is left alone", () => {
    const storage = tab();
    keepDraft({ ...ruleDraft(), path: "context.md" }, storage);
    const { writing, id } = page({ storage });
    writing.openRule("line:5", note());
    writing.write(id(), typed("Be very brief."));
    writing.discard();
    assert.ok(draftOf("context.md", storage));
  });
});

describe("giving up what is unsaved", () => {
  it("closes the form, so nothing typed later is without a guard", () => {
    const { writing, id } = page();
    writing.openRule("line:5", note());
    writing.write(id(), typed("Typed."));
    assert.equal(writing.unsaved(), true);
    writing.discard();
    assert.equal(writing.form(), null);
    writing.openRule("line:5", note());
    writing.write(id(), typed("Typed again."));
    assert.equal(writing.unsaved(), true, "and the next form is guarded again");
  });
});

describe("a rule that waits for its note", () => {
  const waiting = (draft = ruleDraft()) => {
    const storage = tab();
    keepDraft(draft, storage);
    return page({ storage, file: null });
  };

  it("keeps its draft until its form is open", () => {
    const { writing, draft } = waiting();
    assert.equal(writing.form(), null);
    assert.equal(draft()?.rule?.rule, "Be very brief.");
    writing.read(note(`Intro\n\n${CONTENT}`), "en");
    const form = writing.form();
    assert.equal(form?.kind === "rule" && form.place, "line:7");
    assert.deepEqual([form?.restored, writing.rule()?.rule, writing.rule()?.when, writing.rule()?.was], [true, "Be very brief.", "always", "Be brief."]);
    assert.equal(draft(), null);
  });

  it("opens the whole note, with the rule at its end, when the note has no rules left", () => {
    const { writing, draft } = waiting();
    writing.read(note("# Site\n\nText.\n", "v2"), "en");
    assert.deepEqual(writing.editing(), { base: note("# Site\n\nText.\n", "v2"), text: "# Site\n\nText.\n\nBe very brief. When: always.\n", reason: "" });
    assert.deepEqual([writing.form()?.restored, writing.unsaved(), draft()], [true, true, null]);
  });

  it("stays when the note can't be read, and is told of once", () => {
    const { writing, draft, storage } = waiting();
    assert.equal(writing.unread()?.rule, "Be very brief.");
    assert.equal(writing.unread(), null);
    assert.equal(draft()?.rule?.rule, "Be very brief.");
    assert.equal(draftToOpen(storage), null, "the interface doesn't go back to that note by itself");
    assert.equal(page({ storage, file: null }).writing.unread(), null, "nor says it again");
    writing.read(note(), "en");
    assert.equal(writing.rule()?.rule, "Be very brief.", "but the note is there again, and so is the text");
  });

  it("is not added again when the note has it already: only its answer got lost", () => {
    const { writing, draft } = waiting();
    writing.read(note(CONTENT.replace("Be brief.", "Be very brief. When: always.")), "en");
    assert.equal(writing.form(), null);
    assert.equal(draft(), null);
  });
});

describe("the editor", () => {
  const editing = (over: Parameters<typeof page>[0] = {}) => {
    const one = page(over);
    one.writing.openEditor(note());
    one.writing.write(one.id(), { text: LONGER });
    return one;
  };

  it("after a refused save keeps its text and a draft, and the next save takes the place of the note just read", () => {
    const { writing, id, draft } = editing();
    assert.equal(versionToSave(writing.save(id())!), "v1");
    writing.notSaved(id(), note("by an assistant\n", "v2"));
    assert.equal(writing.editing()?.text, LONGER);
    assert.equal(draft()?.editing?.text, LONGER);
    assert.equal(draft()?.editing?.over, undefined, "opened again, it asks again");
    const again = writing.save(id())!;
    assert.equal(versionToSave(again), "v2");
    assert.equal(writing.saved(id(), again.text, "v3"), "all");
    assert.deepEqual([writing.form(), draft()], [null, null]);
  });

  it("keeps the note's own line endings, that the page's text box doesn't have", () => {
    const file = note("one\r\ntwo\r\n");
    const { writing, id } = page({ file });
    writing.openEditor(file);
    assert.equal(textInBox(writing.editing()!), "one\ntwo\n");
    writing.write(id(), { text: "one\ntwo\nthree\n" });
    assert.equal(writing.editing()?.text, "one\r\ntwo\r\nthree\r\n");
    writing.write(id(), { text: "one\ntwo\n" });
    assert.equal(writing.unsaved(), false, "nothing is left to save");
  });

  it("makes the note again when it is gone, once the owner knows", () => {
    const { writing, id } = editing();
    writing.save(id());
    writing.notSaved(id(), null);
    assert.equal(versionToSave(writing.save(id())!), "");
  });

  it("starts from the note as it was last read, when it was asked for on an older one", () => {
    const { writing } = page({ file: note("newer\n", "v2") });
    writing.openEditor(note());
    assert.deepEqual(writing.editing(), { base: note("newer\n", "v2"), text: "newer\n", reason: "" });
  });

  it("never goes over a new version that was only read", () => {
    const { writing, id } = editing();
    writing.read(note("by an assistant\n", "v2"), "en");
    assert.equal(versionToSave(writing.save(id())!), "v1");
    writing.notSaved(id(), note("by an assistant\n", "v2"));
    writing.read(note("and another change\n", "v3"), "en");
    assert.equal(versionToSave(writing.save(id())!), "v2", "nor over one that came after the refusal");
  });

  it("is saved again when that was asked for during a save, and is all saved only then", () => {
    const { writing, id } = editing();
    const first = writing.save(id())!;
    writing.write(id(), { text: `${LONGER}still more\n` });
    assert.equal(writing.save(id()), null);
    assert.equal(writing.saved(id(), first.text, "v2"), "again");
    const second = writing.save(id())!;
    assert.deepEqual([second.text, versionToSave(second)], [`${LONGER}still more\n`, "v2"]);
    assert.equal(writing.saved(id(), second.text, "v3"), "all");
    assert.equal(writing.form(), null);
  });

  it("stays open with what was typed during a save, when nobody asked to save it", () => {
    const { writing, id } = editing();
    const first = writing.save(id())!;
    writing.write(id(), { text: `${LONGER}still more\n` });
    assert.equal(writing.saved(id(), first.text, "v2"), "more");
    assert.deepEqual([writing.unsaved(), writing.editing()?.base.version], [true, "v2"]);
  });

  it("can be saved again after a save that failed, on the same version", () => {
    const { writing, id, draft } = editing();
    writing.save(id());
    writing.save(id());
    writing.notSaved(id());
    assert.equal(versionToSave(writing.save(id())!), "v1");
    assert.equal(draft(), null, "nobody was told to look elsewhere");
  });

  it("closes when it is saved with no change", () => {
    const { writing, id } = page({ edit: true });
    assert.equal(writing.form()?.kind, "editor", "a note that was just made is in it");
    assert.equal(writing.save(id()), null);
    assert.equal(writing.form(), null);
  });
});

describe("the note read again under a rule's form", () => {
  const ruleAt = (place: string, text?: string) => {
    const one = page();
    one.writing.openRule(place, note());
    if (text) one.writing.write(one.id(), typed(text));
    return one;
  };
  const place = ({ writing }: ReturnType<typeof page>) => {
    const form = writing.form();
    return form?.kind === "rule" ? [form.place, form.file.version] : null;
  };

  it("takes it along when only steps were ticked", () => {
    const one = ruleAt("line:5", "Typed.");
    one.writing.read(note(CONTENT.replace("[ ]", "[x]"), "v2"), "en");
    assert.deepEqual(place(one), ["line:5", "v2"]);
    assert.equal(one.writing.rule()?.rule, "Typed.");
  });

  const moved = note(CONTENT.replace("- Use pnpm.\n", ""), "v2");

  it("moves it with its rule, and with the text that was typed", () => {
    const one = ruleAt("line:5", "Typed.");
    const id = one.id();
    one.writing.read(moved, "en");
    assert.deepEqual(place(one), ["line:4", "v2"]);
    assert.deepEqual([one.writing.rule()?.rule, one.id(), one.draft()], ["Typed.", id, null]);
    const added = ruleAt("add:Project rules", "Typed.");
    added.writing.read(moved, "en");
    assert.deepEqual(place(added), ["add:Project rules", "v2"]);
  });

  it("leaves it on the note it was opened on when its rule is not there as it was, and keeps a draft: the owner may reload", () => {
    const under = CONTENT.replace("- Be brief.\n", "- Be brief.\n  - Not on Fridays.\n");
    for (const content of [CONTENT.replace("Be brief.", "Be brief, always."), under]) {
      const one = ruleAt("line:5", "Typed.");
      one.writing.read(note(content, "v2"), "en");
      assert.deepEqual(place(one), ["line:5", "v1"], content);
      assert.equal(one.draft()?.rule?.rule, "Typed.");
      one.writing.read(note(CONTENT, "v3"), "en");
      assert.deepEqual([place(one), one.draft()], [["line:5", "v3"], null]);
    }
  });

  it("doesn't move it, nor its text, while a save of it is on its way", () => {
    const one = ruleAt("line:5", "Typed.");
    assert.equal(one.writing.sendRule(one.id()), true);
    assert.equal(one.writing.sendRule(one.id()), false, "one at a time");
    one.writing.read(moved, "en");
    assert.deepEqual(place(one), ["line:5", "v1"]);
    one.writing.notSaved(one.id());
    assert.deepEqual(place(one), ["line:4", "v2"], "it was not saved: it goes on");
    assert.equal(one.writing.sendRule(one.id()), true);
  });

  it("goes on as the rule a save left there, when its answer got lost", () => {
    const landed = note(CONTENT.replace("- Use tabs.\n", "- Use tabs.\n- Typed.\n"), "v2");
    const sent = () => {
      const one = ruleAt("add:Project rules", "Typed");
      one.writing.sendRule(one.id());
      one.writing.notSaved(one.id());
      return one;
    };
    const written = sent();
    written.writing.write(written.id(), typed("Typed, and more."));
    written.writing.read(landed, "en");
    assert.deepEqual(place(written), ["line:7", "v2"]);
    assert.deepEqual([written.writing.rule()?.was, written.writing.rule()?.rule], ["Typed.", "Typed, and more."]);
    const same = sent();
    same.writing.read(landed, "en");
    assert.equal(same.writing.form(), null, "all of it is saved");
  });

  it("never takes another rule of the note for the one that was sent", () => {
    const one = ruleAt("add:Project rules", "Use tabs.");
    one.writing.sendRule(one.id());
    one.writing.notSaved(one.id());
    one.writing.write(one.id(), typed("Use tabs in Go."));
    one.writing.read(moved, "en");
    assert.equal(one.writing.rule()?.was, null);
  });

  it("opens the whole note for a line that is no rule in its text", () => {
    assert.equal(ruleAt("line:2").writing.form()?.kind, "editor");
  });
});
