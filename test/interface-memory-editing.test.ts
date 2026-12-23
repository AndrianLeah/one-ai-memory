/** The text being written on a note's page: what a save sends, what stays after it, and what outlives the session. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { MemoryFile } from "../src/api-types.ts";
import { type Draft, draftOf, draftToOpen, dropDraft, keepDraft } from "../web/src/memory/draft.ts";
import { type Editing, follow, hasChanges, refused, saved, sameButTicks, startEditing, versionToSave } from "../web/src/memory/editing.ts";
import { hasRule, placeOf, type RuleDraft, ruleAt, ruleChanged, sameRule, startRule, withRuleAtEnd } from "../web/src/memory/rule.ts";

const note = (content: string, version: string): MemoryFile => ({ path: "projects/site.md", content, version, protected: false });
const typed = (editing: Editing, text: string): Editing => ({ ...editing, text });

describe("the editor", () => {
  it("sends the version of the text it started from, whatever is read meanwhile", () => {
    const writing = typed(startEditing(note("one\n", "v1")), "one and more\n");
    const after = follow(writing, note("one, by an assistant\n", "v2"));
    assert.deepEqual([after.base.content, after.base.version, after.text], ["one\n", "v1", "one and more\n"]);
    assert.equal(hasChanges(after), true);
  });

  it("goes on from the note as it is now while nobody wrote in it", () => {
    const after = follow({ ...startEditing(note("old\n", "v1")), reason: "why" }, note("new\n", "v2"));
    assert.deepEqual([after.base.version, after.text, after.reason, hasChanges(after)], ["v2", "new\n", "why", false]);
  });

  it("keeps what was typed while the save was on its way, and saves it on top of it", () => {
    const sent = typed(startEditing(note("a\n", "v1")), "ab\n");
    const after = saved(typed(sent, "abc\n"), sent.text, "v2");
    assert.deepEqual([after.base.content, after.base.version, after.text], ["ab\n", "v2", "abc\n"]);
    assert.equal(hasChanges(after), true, "the editor stays open");
    assert.equal(hasChanges(saved(sent, sent.text, "v2")), false, "nothing typed since: it can close");
  });

  it("saves over another version only once a save was refused because of it", () => {
    const writing = typed(startEditing(note("one\n", "v1")), "mine\n");
    const told = refused(writing, note("by an assistant\n", "v2"));
    assert.deepEqual([versionToSave(writing), versionToSave(told), told.text, told.base.version], ["v1", "v2", "mine\n", "v1"]);
    assert.equal(versionToSave(refused(writing, null)), "", "the note is gone: a save makes it");
    assert.equal(versionToSave(saved(told, "mine\n", "v3")), "v3");
  });

  it("has nothing to save once the note says the same", () => {
    const after = follow(typed(startEditing(note("one\n", "v1")), "two\n"), note("two\n", "v2"));
    assert.deepEqual([hasChanges(after), after.base.version], [false, "v2"]);
  });
});

describe("a rule's form", () => {
  it("starts from the rule on its line, in the notes of every system", () => {
    const content = "# Site\r\n\r\n## Project rules\r\n\r\n### Texts\r\n\r\n1. Be brief,\r\n   and clear. When: always.\r\n";
    assert.deepEqual(ruleAt(content, 6), { text: "Be brief, and clear. When: always.", group: "Project rules › Texts" });
    assert.equal(ruleAt(content, 2), null);
  });
  it("goes on over a step that was ticked, which moves no line", () => {
    assert.equal(sameButTicks("- rule\n\n- [ ] one\n  1. [X] two\n", "- rule\n\n- [x] one\n  1. [ ] two\n"), true);
    assert.equal(sameButTicks("- rule\r\n- [ ] one\r\n", "- rule\r\n- [x] one\r\n"), true);
    assert.equal(sameButTicks("- rule\n\n> - [ ] one\n", "- rule\n\n> - [x] one\n"), true);
  });
  it("stays on its text over any other change", () => {
    assert.equal(sameButTicks("- rule\n- [ ] one\n", "- another\n- [x] one\n"), false);
    assert.equal(sameButTicks("- [ ] one\n", "- new\n- [ ] one\n"), false);
    assert.equal(sameButTicks("text [ ] here\n", "text [x] here\n"), false);
  });
});

describe("a draft", () => {
  /** The browser's storage for one tab. */
  function storage(full = false): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
    const kept = new Map<string, string>();
    return {
      getItem: (key) => kept.get(key) ?? null,
      setItem: (key, value) => {
        if (full) throw new DOMException("full", "QuotaExceededError");
        kept.set(key, value);
      },
      removeItem: (key) => void kept.delete(key),
    };
  }
  const editing = typed(startEditing(note("one\n", "v1")), "one, not saved\n");
  const draft: Draft = { path: "projects/site.md", editing };

  it("waits for its note until it is taken", () => {
    const tab = storage();
    assert.equal(draftToOpen(tab), null);
    keepDraft(draft, tab);
    assert.deepEqual(draftToOpen(tab), draft, "whatever the note, to know where to go back");
    assert.deepEqual(draftOf("projects/site.md", tab), draft);
    assert.equal(draftOf("context.md", tab), null);
    dropDraft("projects/site.md", tab);
    assert.equal(draftOf("projects/site.md", tab), null);
  });

  it("of one note leaves alone that of another", () => {
    const tab = storage();
    const other: Draft = { ...draft, path: "context.md" };
    keepDraft(draft, tab);
    keepDraft(other, tab);
    assert.deepEqual([draftOf("projects/site.md", tab), draftToOpen(tab)], [draft, other], "the last one is the first to go back to");
    keepDraft({ ...other, told: true }, tab);
    assert.deepEqual(draftToOpen(tab), draft, "but not to a note that can't be opened");
    dropDraft("projects/site.md", tab);
    assert.deepEqual([draftToOpen(tab), draftOf("context.md", tab)?.path], [null, "context.md"]);
  });

  it("is only a help: storage that is full, missing or holds something else breaks nothing", () => {
    keepDraft(draft, storage(true));
    for (const text of ["", "{", "null", "3", '"x"', "{}", "[null]", '[{"path":3}]', '[{"path":"a.md"}]']) {
      const tab = storage();
      tab.setItem("one-ai-memory:drafts", text);
      assert.equal(draftToOpen(tab), null, text);
      keepDraft(draft, tab);
      assert.deepEqual(draftToOpen(tab), draft, text);
    }
  });

  it("is not kept by a browser that refuses to, and the page goes on", (t) => {
    const before = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
    t.after(() => (before ? Object.defineProperty(globalThis, "sessionStorage", before) : Reflect.deleteProperty(globalThis, "sessionStorage")));
    Object.defineProperty(globalThis, "sessionStorage", {
      configurable: true,
      get: () => {
        throw new DOMException("denied", "SecurityError");
      },
    });
    keepDraft(draft);
    assert.equal(draftOf("projects/site.md"), null);
    dropDraft("projects/site.md");
  });
});

describe("a rule that is being written", () => {
  const CONTENT = "# Site\n\n## Project rules\n\n- Use pnpm. When: always.\n- Use tabs.\n\n### Texts\n\n- Be brief.\n";
  const rule = (was: string | null, group: string | null, text = "x"): RuleDraft => ({ was, group, rule: text, when: "", why: "" });

  it("starts from its line, in its parts, or from nothing in a group", () => {
    assert.deepEqual(startRule("line:4", CONTENT), { was: "Use pnpm. When: always.", group: "Project rules", rule: "Use pnpm.", when: "always", why: "" });
    assert.deepEqual(startRule("add:Project rules › Texts", CONTENT), { ...rule(null, "Project rules › Texts"), rule: "" });
    assert.equal(startRule("line:2", CONTENT), null);
  });

  it("is unsaved once a part of it is another one", () => {
    const start = startRule("line:4", CONTENT)!;
    assert.equal(ruleChanged(start), false);
    assert.equal(ruleChanged({ ...start, why: "it is faster" }), true);
    assert.equal(ruleChanged(rule(null, "Project rules", "")), false);
    assert.equal(ruleChanged(rule(null, "Project rules")), true);
  });

  it("is the same rule only while it is there as it was", () => {
    assert.equal(sameRule(rule("Use tabs.", "Project rules"), `Intro\n${CONTENT}`), "line:6");
    assert.equal(sameRule(rule("Use spaces.", "Project rules"), CONTENT), null);
    assert.equal(sameRule(rule(null, "Project rules"), CONTENT), "add:Project rules");
    assert.equal(sameRule(rule(null, "Another group"), CONTENT), null);
  });

  it("opens again on that rule, wherever its line is now", () => {
    assert.equal(placeOf(rule("Use tabs.", "Project rules"), CONTENT), "line:5");
    assert.equal(placeOf(rule("Use tabs.", "Project rules"), `Intro\n${CONTENT}`), "line:6");
  });

  it("opens in its group when it is a new one", () => {
    assert.equal(placeOf(rule(null, "Project rules › Texts"), CONTENT), "add:Project rules › Texts");
  });

  it("becomes a new one when it is gone, in its group or in the last one there is", () => {
    assert.equal(placeOf(rule("Use npm.", "Project rules › Texts"), CONTENT), "add:Project rules › Texts");
    assert.equal(placeOf(rule("Use npm.", "Another group"), CONTENT), "add:Project rules › Texts");
    assert.equal(placeOf(rule("Use npm.", "Project rules"), "# Site\n\nNo rules.\n"), null);
  });

  it("is in the note already when a rule says the same, in any language's words", () => {
    const written = { ...rule(null, "Project rules", "Use pnpm"), when: "always" };
    assert.equal(hasRule(written, CONTENT), true);
    assert.equal(hasRule(written, CONTENT.replace("When: always.", "Quando: always.")), true);
    assert.equal(hasRule({ ...written, when: "" }, CONTENT), false);
    assert.equal(hasRule(rule(null, null, "First"), "# Site\n\n- First\n"), false, "a list that is not of rules");
  });

  it("goes at the end of the note, in the memory's words, when there is no place for it", () => {
    const written = { ...rule(null, null, "Be brief"), why: "time is short" };
    assert.equal(withRuleAtEnd("# Site\r\n\r\nText.\r\n\r\n", written, "it"), "# Site\r\n\r\nText.\r\n\r\nBe brief. Perché: time is short.\r\n");
    assert.equal(withRuleAtEnd("", written, "en"), "Be brief. Why: time is short.\n");
  });
});
