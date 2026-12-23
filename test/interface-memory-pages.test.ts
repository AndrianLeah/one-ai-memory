/** The memory pages' own rules, apart from their components: a new note, a moved one, the outline, what Today says. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { HealthIssue } from "../src/api-types.ts";
import { LAYOUTS, MEMORY_LANGS } from "../src/layouts.ts";
import { appEn } from "../web/src/i18n/messages/app.en.ts";
import { fileName, folderOf, foldersOf, newNotePath, startingText } from "../web/src/memory/new-note.ts";
import { itemInView, outlineOf, sectionRead } from "../web/src/memory/outline.ts";
import { contextBudget, issueText, lastVisit } from "../web/src/memory/today.ts";

describe("a new note", () => {
  it("goes in the memory's own folders, whatever the interface's language", () => {
    for (const lang of MEMORY_LANGS) {
      const layout = LAYOUTS[lang];
      assert.equal(newNotePath("project", " String Tuner ", "2026-12", layout), `${layout.projects}string-tuner.md`);
      assert.equal(newNotePath("journal", "ignored", "2026-12", layout), `${layout.journal}2026-12.md`);
      assert.equal(newNotePath("root", "Ideas", "2026-12", layout), "ideas.md");
      assert.equal(newNotePath("project", "  ", "2026-12", layout), "", "no name yet");
      assert.equal(newNotePath("project", "?!", "2026-12", layout), "", "nor one a file could have");
    }
  });

  it("starts from the project template, with its own name for a title", () => {
    const template = "# Project name\n\nOne line.\n\n## Status\n";
    assert.equal(startingText({ place: "project", name: " Site ", month: "2026-12", lang: "en", template }), "# Site\n\nOne line.\n\n## Status\n");
    assert.equal(startingText({ place: "project", name: "Cash $& $1 $$", month: "2026-12", lang: "en", template }), "# Cash $& $1 $$\n\nOne line.\n\n## Status\n");
    assert.equal(startingText({ place: "project", name: "Site", month: "2026-12", lang: "en", template: "One line.\n" }), "# Site\n\nOne line.\n");
    assert.equal(startingText({ place: "project", name: "Site", month: "2026-12", lang: "en" }), "# Site\n\n");
    assert.equal(startingText({ place: "root", name: "Ideas", month: "2026-12", lang: "en" }), "# Ideas\n\n");
  });

  it("is a journal titled as the memory's language writes months", () => {
    const heading = (lang: (typeof MEMORY_LANGS)[number]) => startingText({ place: "journal", name: "", month: "2026-12", lang });
    assert.equal(heading("en"), `${LAYOUTS.en.journalHeading.replace("{month}", "December 2026")}\n\n`);
    assert.equal(heading("ja"), `${LAYOUTS.ja.journalHeading.replace("{month}", "2026年12月")}\n\n`);
  });
});

describe("where a note can move", () => {
  it("is the top level and every folder there is, the inner ones too", () => {
    assert.equal(folderOf("projects/work/beta.md"), "projects/work/");
    assert.equal(folderOf("lessons.md"), "");
    assert.deepEqual(foldersOf([{ path: "projects/work/beta.md" }, { path: "projects/a.md" }, { path: "archive/b.md" }, { path: "context.md" }]), ["", "archive/", "projects/", "projects/work/"]);
  });
  it("has a file name in any alphabet, of a length every system takes", () => {
    assert.equal(fileName("Perché no?"), "perche-no");
    assert.equal(fileName("ガイド"), "ガイド");
    assert.equal(fileName("?!"), "");
    assert.equal(fileName("a".repeat(200)).length, 80);
  });
});

describe("a note's outline", () => {
  const heading = (depth: 2 | 3, id: string) => ({ depth, id, text: id.toUpperCase() });
  const items = outlineOf([heading(3, "early"), heading(2, "a"), heading(3, "a1"), heading(2, "b"), heading(3, "b1")]);

  it("has the sections and the ones inside them, but no ### before any ##", () => {
    assert.deepEqual(items, [
      { id: "a", text: "A", parent: null },
      { id: "a1", text: "A1", parent: "a" },
      { id: "b", text: "B", parent: null },
      { id: "b1", text: "B1", parent: "b" },
    ]);
  });

  it("marks the last section whose title went by, or the first at the top of the note", () => {
    assert.equal(itemInView([200, 400, 900]), 0);
    assert.equal(itemInView([-300, 100, 900]), 1);
    assert.equal(itemInView([-900, -500, 139]), 2);
    assert.equal(itemInView([]), 0);
  });

  it("opens the section that is being read", () => {
    assert.equal(sectionRead(items, "b1"), "b");
    assert.equal(sectionRead(items, "a"), "a");
    assert.equal(sectionRead(items, null), null);
  });
});

describe("Today", () => {
  const HOUR = 3_600_000;
  it("counts what is new since the last visit, which ends after an hour away", () => {
    const kept = new Map<string, string>();
    const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
    const start = Date.parse("2026-12-20T09:00:00Z");
    assert.equal(lastVisit(storage, start), null, "the first visit has nothing before it");
    assert.equal(lastVisit(storage, start + HOUR / 2), null, "still the same visit");
    const back = start + 5 * HOUR;
    assert.equal(lastVisit(storage, back), "2026-12-20T09:30:00.000Z");
    assert.equal(lastVisit(storage, back + HOUR / 2), "2026-12-20T09:30:00.000Z", "it stays put while you work");
  });

  it("says each thing that needs care, with the note's name", () => {
    const issues: HealthIssue[] = [
      { kind: "contextLarge", path: "context.md", percent: 90 },
      { kind: "indexFull", count: 300, limit: 250 },
      { kind: "noteLarge", path: "a.md", kb: 20 },
      { kind: "noSummary", path: "a.md" },
      { kind: "stale", path: "a.md", days: 90 },
      { kind: "untitled", path: "a.md", count: 2 },
      { kind: "brokenLink", path: "a.md", target: "b.md" },
    ];
    const texts = issues.map((issue) => issueText(issue, (path) => `«${path}»`));
    assert.equal(new Set(texts).size, issues.length);
    for (const [i, text] of texts.entries()) {
      assert.doesNotMatch(text, /[{}]/);
      if (i > 1) assert.match(text, /«a\.md»/);
    }
  });

  it("gives the size of what a chat starts from in round numbers", () => {
    const { tokens, size } = contextBudget(20_480);
    assert.deepEqual([tokens, size], ["5,100", "20"]);
    assert.match(appEn["app.today.budget"], /\{size\} KB.*\{tokens\}/);
  });
});
