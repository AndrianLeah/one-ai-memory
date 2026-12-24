/** The Activity page as it is drawn: what a change offers, and the time on its row. */

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createElement } from "react";
import type { CommitDetail } from "../src/api-types.ts";
import { showIn } from "../web/src/i18n/translate.ts";
import { clockTime } from "../web/src/time.ts";
import { type Interface, openInterface } from "./interface-page.ts";

let page: Interface;
let activity: typeof import("../web/src/pages/activity.tsx");
const zone = process.env.TZ;

before(async () => {
  page = await openInterface();
  activity = await page.load("pages/activity.tsx");
});
after(async () => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
  showIn("en");
  await page.close();
});

const change = (path: string): CommitDetail => ({
  sha: "c1",
  date: "2026-12-20T10:00:00Z",
  subject: "s",
  label: "Claude",
  client: "claude",
  sensitive: false,
  parent: "c0",
  files: [{ path, status: "modified", previous: null, patch: null }],
});
const actions = (path: string) => page.draw(createElement(activity.ChangeActions, { detail: change(path), onUndone: () => undefined })).html;

describe("a change that is open", () => {
  it("offers Undo only when it touched a note", () => {
    assert.match(actions("context.md"), /Undo/);
    assert.match(actions("context.md"), /Open/);
    assert.equal(actions(".github/workflows/check.yml"), "");
  });
});

describe("what a change did", () => {
  const drawn = async (patch: string) => {
    const { Diff } = await page.load<typeof import("../web/src/components/changes.tsx")>("components/changes.tsx");
    return page.draw(createElement(Diff, { patch })).html;
  };

  it("shows a line that changed as before and after, each with its own version only", async () => {
    const html = await drawn("@@ -1,3 +1,3 @@\n # Tuner\n \n-- [ ] Test it\n+- [x] Test it");
    const [before, after] = [html.slice(0, html.indexOf("half-new")), html.slice(html.indexOf("half-new"))];
    assert.match(before, /\[ \] Test it/);
    assert.doesNotMatch(before, /\[x\]/);
    assert.match(after, /\[x\] Test it/);
    assert.doesNotMatch(after, /\[ \]/);
    assert.doesNotMatch(html, /@@/);
  });

  it("shows lines only added, or only removed, once", async () => {
    const html = await drawn("@@ -1 +1,2 @@\n # Tuner\n+New line");
    assert.doesNotMatch(html, /halves/);
    assert.equal(html.match(/New line/g)?.length, 1);
  });
});

describe("the time of a change", () => {
  it("is the reader's clock, written as the language does", () => {
    process.env.TZ = "Europe/Rome";
    showIn("en");
    assert.match(clockTime("2026-12-20T08:05:00Z"), /^9:05\sAM$/);
    showIn("de");
    assert.equal(clockTime("2026-12-20T08:05:00Z"), "9:05");
  });
});
