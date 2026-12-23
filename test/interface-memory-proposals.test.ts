/** A proposal's card: what it shows is what approving it does, also after the page was read again. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PendingProposal, RuleGroup } from "../src/api-types.ts";
import { appEn } from "../web/src/i18n/messages/app.en.ts";
import { approvalOf, importedText, NO_CHOICE, proposalView, withoutProposal } from "../web/src/memory/proposal.ts";

const group = (path: string, items: string[], rules = true): RuleGroup => ({ path, rules, items: items.map((text, i) => ({ n: rules ? i + 1 : null, text })) });
const proposal = (over: Partial<PendingProposal> = {}): PendingProposal => ({
  id: "p1",
  date: "2026-12-20",
  author: "Claude",
  kind: "add",
  rule: "Use tabs",
  replaces: null,
  target: "context.md",
  group: "Global rules",
  when: "always",
  why: null,
  body: "",
  section: "Global rules",
  line: "Use tabs. When: always.",
  lines: { rules: "Use tabs. When: always.", other: "Use tabs." },
  groups: [group("Global rules", ["Be brief.", "Use spaces."]), group("Links", ["one"], false)],
  match: null,
  similar: null,
  ...over,
});
const textsOf = (view: ReturnType<typeof proposalView>) => view.items.map((item) => `${item.removed ? "-" : " "}${item.text}`);

describe("a new rule", () => {
  it("goes in the section that is shown, worded for it", () => {
    const view = proposalView(proposal(), NO_CHOICE);
    assert.deepEqual([view.group, view.line, view.canApprove], ["Global rules", "Use tabs. When: always.", true]);
    assert.deepEqual(view.sections, ["Global rules", "Links"]);
    assert.deepEqual(approvalOf(proposal(), view), { id: "p1", kind: "add", target: "context.md", rule: "Use tabs. When: always.", group: "Global rules" });
    const links = proposalView(proposal(), { ...NO_CHOICE, group: "Links" });
    assert.deepEqual([links.line, links.items.map((item) => item.text)], ["Use tabs.", ["one"]]);
    assert.equal(approvalOf(proposal(), links).group, "Links");
  });

  it("of a note without rules shows the section that will be made, and lets another be chosen", () => {
    const none = proposal({ group: null, section: "Project rules", groups: [group("Links", ["one"], false)] });
    const view = proposalView(none, NO_CHOICE);
    assert.equal(view.group, null, "a new section, not the first of the list");
    assert.deepEqual(view.sections, [null, "Links"], "null: the new one");
    assert.deepEqual(view.items, []);
    assert.equal(approvalOf(none, view).group, undefined);
    assert.equal(approvalOf(none, proposalView(none, { ...NO_CHOICE, group: "Links" })).group, "Links");
  });

  it("goes back to the proposed section when the chosen one is gone", () => {
    assert.equal(proposalView(proposal({ groups: [group("Global rules", [])] }), { ...NO_CHOICE, group: "Links" }).group, "Global rules");
  });

  it("can't be approved empty, and is written as the owner words it", () => {
    assert.equal(proposalView(proposal(), { ...NO_CHOICE, wording: " a " }).canApprove, false);
    const view = proposalView(proposal(), { ...NO_CHOICE, wording: "  Use tabs everywhere.  " });
    assert.equal(approvalOf(proposal(), view).rule, "Use tabs everywhere.");
  });

  it("can become a change of the rule it looks like, as that rule is now", () => {
    const like = (text: string) => proposal({ similar: { n: 2, text, path: "Global rules" }, groups: [group("Global rules", ["Be brief.", text])] });
    const choice = { ...NO_CHOICE, kind: "change" as const };
    const view = proposalView(like("Use spaces."), choice);
    assert.deepEqual(textsOf(view), [" Be brief.", "-Use spaces."]);
    assert.deepEqual(approvalOf(like("Use spaces."), view), {
      id: "p1",
      kind: "change",
      target: "context.md",
      rule: "Use tabs. When: always.",
      replaces: "Use spaces.",
      section: "Global rules",
    });
    assert.equal(proposalView(like("Use two spaces."), choice).match?.text, "Use two spaces.");
    assert.equal(proposalView(proposal(), choice).gone, true);
  });
});

describe("a change or a removal", () => {
  const change = (match: PendingProposal["match"], over: Partial<PendingProposal> = {}) => proposal({ kind: "change", replaces: "Use spaces.", match, ...over });

  it("touches the line that is shown, in its own section", () => {
    const groups = [group("Frontend", ["Vitest", "Vitest"], false), group("Backend", ["Vitest"], false)];
    const removal = proposal({ kind: "remove", rule: "Vitest", groups, match: { path: "Frontend", n: null, text: "Vitest" } });
    const view = proposalView(removal, NO_CHOICE);
    assert.deepEqual(textsOf(view), ["-Vitest", " Vitest"], "one line, not all that read the same");
    assert.deepEqual(approvalOf(removal, view), { id: "p1", kind: "remove", target: "context.md", replaces: "Vitest", section: "Frontend" });
  });

  it("follows the note when the page is read again", () => {
    const found = change({ path: "Global rules", n: 2, text: "Use spaces." });
    assert.equal(proposalView(found, NO_CHOICE).gone, false);
    assert.equal(proposalView(change(null), NO_CHOICE).gone, true);
    assert.equal(proposalView(change(null), NO_CHOICE).canApprove, false);
    const moved = proposalView(change({ path: "Links", n: null, text: "Use spaces!" }), NO_CHOICE);
    assert.deepEqual([moved.match?.text, moved.line], ["Use spaces!", "Use tabs."]);
  });

  it("whose line is gone can be added instead", () => {
    const view = proposalView(change(null), { ...NO_CHOICE, kind: "add" });
    assert.deepEqual([view.kind, view.gone, view.canApprove, view.group], ["add", false, true, "Global rules"]);
  });
});

describe("the page after a decision", () => {
  it("no longer has the proposal, so it can't be decided twice", () => {
    const data = { proposalsFile: "proposals.md", decided: [], globalGroups: [], pending: [proposal(), proposal({ id: "p2" })] };
    assert.deepEqual(withoutProposal(data, "p1").pending.map((one) => one.id), ["p2"]);
  });

  it("says what an import left out, and only that", () => {
    const text = (key: keyof typeof appEn, n: number) => appEn[key].replace("{n}", String(n));
    assert.equal(importedText({ added: 2, duplicates: 0, sensitive: 0, skipped: 0 }), text("app.import.added.other", 2));
    assert.equal(
      importedText({ added: 1, duplicates: 2, sensitive: 1, skipped: 3 }),
      [text("app.import.added.one", 1), text("app.import.duplicates.other", 2), text("app.import.sensitive.one", 1), text("app.import.skipped.other", 3)].join(" · "),
    );
  });
});
