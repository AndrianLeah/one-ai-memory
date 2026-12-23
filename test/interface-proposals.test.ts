/** The Proposals page as it is drawn: what the card shows, what approving it sends, and what stays on the page. */

import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { createElement } from "react";
import type { PendingProposal, Proposals, RuleGroup } from "../src/api-types.ts";
import { type Interface, openInterface, refused, settled } from "./interface-page.ts";

let page: Interface;
let api: typeof import("../web/src/api/index.ts");
let proposals: typeof import("../web/src/pages/proposals.tsx");

before(async () => {
  page = await openInterface();
  api = await page.load("api/index.ts");
  proposals = await page.load("pages/proposals.tsx");
});
after(() => page.close());
beforeEach(() => {
  page.asked();
  page.answer(() => ({ target: "projects/site.md", line: "", kind: "add" }));
});

const group = (path: string, items: string[], rules = true): RuleGroup => ({ path, rules, items: items.map((text, i) => ({ n: rules ? i + 1 : null, text })) });
const proposal = (over: Partial<PendingProposal> = {}): PendingProposal => ({
  id: "p1",
  date: "2026-12-20",
  author: "Claude",
  kind: "add",
  rule: "Use tabs",
  replaces: null,
  target: "projects/site.md",
  group: null,
  when: null,
  why: null,
  body: "",
  section: "Project rules",
  line: "Use tabs.",
  lines: { rules: "Use tabs.", other: "Use tabs." },
  groups: [group("Links", ["one"], false)],
  match: null,
  similar: null,
  ...over,
});
const removal = (under?: number) =>
  proposal({
    kind: "remove",
    rule: "Vitest",
    groups: [group("Frontend", ["Vitest", "Vitest"], false)],
    match: { path: "Frontend", n: null, text: "Vitest", ...(under !== undefined && { under }) },
  });

const show = (...pending: PendingProposal[]) => {
  const data: Proposals = { proposalsFile: "proposals.md", pending, decided: [], globalGroups: [] };
  api.setCached("GET /api/proposals", data);
};
const draw = () => page.draw(createElement(proposals.ProposalsPage));
const approve = async () => {
  draw().props({ children: "Approve" }).onClick();
  await settled();
  await settled();
};

describe("a new rule for a note without rules", () => {
  it("shows the section that will be made, not the first of the list", () => {
    show(proposal());
    const { html, props } = draw();
    assert.match(html, /<select[^>]*><option value="" selected="">Project rules<\/option><option value="Links">Links<\/option><\/select>/);
    assert.equal(props({ className: "input input-compact" }).value, "");
  });

  it("is approved without naming a section", async () => {
    show(proposal());
    await approve();
    assert.deepEqual(page.asked()[0], {
      route: "POST /api/proposals/approve",
      body: { id: "p1", kind: "add", target: "projects/site.md", rule: "Use tabs.", allowSensitive: false },
    });
  });
});

describe("a removal", () => {
  it("marks one line, not all that read the same, and names its section", async () => {
    show(removal());
    const { html } = draw();
    assert.equal(html.match(/class="preview-removed"/g)?.length, 1);
    assert.doesNotMatch(html, /nested under/);
    await approve();
    assert.deepEqual(page.asked()[0]!.body, { id: "p1", kind: "remove", target: "projects/site.md", replaces: "Vitest", section: "Frontend", allowSensitive: false });
  });

  it("says how many nested lines go with it", () => {
    show(removal(1));
    assert.match(draw().html, /<p class="muted small">The 1 line nested under it goes away too\.<\/p>/);
    show(removal(3));
    assert.match(draw().html, /<p class="muted small">The 3 lines nested under it go away too\.<\/p>/);
  });
});

describe("a decided proposal", () => {
  it("leaves the page at once, before it is read again", async () => {
    show(proposal(), proposal({ id: "p2", rule: "Use spaces" }));
    await approve();
    const { html } = draw();
    assert.doesNotMatch(html, /“Use tabs”/);
    assert.match(html, /“Use spaces”/);
  });

  it("stays when the server refuses", async () => {
    show(proposal());
    page.answer(() => refused(409, "The proposal changed"));
    await approve();
    assert.match(draw().html, /Use tabs/);
  });

  it("is discarded once, however often Enter is pressed", async () => {
    const dialog = await page.load<typeof import("../web/src/pages/proposals/discard-dialog.tsx")>("pages/proposals/discard-dialog.tsx");
    show(proposal(), proposal({ id: "p2", rule: "Use spaces" }));
    const { props } = page.draw(createElement(dialog.DiscardDialog, { proposal: proposal(), onClose: () => undefined }));
    const enter = { key: "Enter", keyCode: 13, shiftKey: false, nativeEvent: { isComposing: false }, preventDefault: () => undefined };
    props({ tag: "textarea" }).onKeyDown(enter);
    props({ tag: "textarea" }).onKeyDown(enter);
    await settled();
    await settled();
    assert.deepEqual(page.asked(), [{ route: "POST /api/proposals/discard", body: { id: "p1" } }]);
    assert.doesNotMatch(draw().html, /“Use tabs”/);
  });
});
