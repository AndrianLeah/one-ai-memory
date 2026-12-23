/** How notes are named, grouped and searched in the interface, in every language a memory can be written in. */

import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import type { MemoryEntry } from "../src/api-types.ts";
import { LAYOUTS, MEMORY_LANGS } from "../src/layouts.ts";
import { marked, plainSnippet } from "../web/src/highlight.ts";
import { appEn } from "../web/src/i18n/messages/app.en.ts";
import { addTexts, showIn } from "../web/src/i18n/translate.ts";
import { describeNote, groupNotes, libraryTitle } from "../web/src/library.ts";
import { parseNotebook } from "../web/src/notebook.ts";

const note = (path: string, more: Partial<MemoryEntry> = {}): MemoryEntry => ({
  path,
  title: null,
  status: null,
  bytes: 0,
  entries: 0,
  updated: null,
  updatedBy: null,
  protected: false,
  ...more,
});

before(() => {
  addTexts("en", appEn);
  showIn("en");
});

describe("the library", () => {
  it("knows a memory's own files in every language", () => {
    for (const lang of MEMORY_LANGS) {
      const layout = LAYOUTS[lang];
      const kindOf = (path: string) => describeNote(note(path), 0, layout.proposals).group;
      assert.equal(kindOf("context.md"), "pinned", lang);
      assert.equal(kindOf(layout.proposals), "pinned", lang);
      assert.equal(kindOf(`${layout.projects}site.md`), "projects", lang);
      assert.equal(kindOf(layout.projectTemplate), "other", lang);
      assert.equal(kindOf(layout.lessons), "notebooks", lang);
      assert.equal(kindOf(`${layout.journal}2026-12.md`), "notebooks", lang);
      assert.equal(kindOf(`${layout.archive}old.md`), "archived", lang);
    }
  });

  it("names a journal after its month, and a project after its title", () => {
    assert.equal(libraryTitle(note("journal/2025-03.md"), "proposals.md"), "March 2025 journal");
    assert.equal(libraryTitle(note("projects/site.md", { title: "The site" }), "proposals.md"), "The site");
    assert.equal(libraryTitle(note("recipes/bread.md"), "proposals.md"), "bread");
  });

  it("puts the fixed groups first, then the owner's folders, then the rest and the archive", () => {
    const files = ["zoo.md", "archive/old.md", "recipes/bread.md", "journal/2026-12.md", "projects/site.md", "proposals.md", "context.md"].map((path) => note(path));
    const groups = groupNotes(files, 0, "proposals.md");
    assert.deepEqual(
      groups.map((group) => [group.id, group.items.map((item) => item.file.path)]),
      [
        ["pinned", ["context.md", "proposals.md"]],
        ["projects", ["projects/site.md"]],
        ["notebooks", ["journal/2026-12.md"]],
        ["folder:recipes", ["recipes/bread.md"]],
        ["other", ["zoo.md"]],
        ["archived", ["archive/old.md"]],
      ],
    );
    assert.equal(groups[3]!.name, "Recipes");
  });
});

describe("a notebook", () => {
  it("lists its entries newest first, whatever the line endings", () => {
    const text = ["# Lessons", "", "Intro.", "", "### npm fails · 2026-12-03 · Claude", "Use npm ci.", "", "### 2026-12-05 · Codex", "Problem: the build stops.", ""];
    for (const eol of ["\n", "\r\n"]) {
      const { preamble, entries } = parseNotebook(text.join(eol));
      assert.equal(preamble.trim(), "# Lessons\n\nIntro.");
      assert.deepEqual(entries, [
        { line: 7, title: "the build stops.", date: "2026-12-05", author: "Codex", body: "Problem: the build stops." },
        { line: 4, title: "npm fails", date: "2026-12-03", author: "Claude", body: "Use npm ci." },
      ]);
    }
  });

  it("names an entry without a title after its problem, in any language", () => {
    for (const [label, words] of [["Problema", "la build si ferma."], ["**Problème** ", "la build s'arrête."], ["問題", "ビルドが止まる。"], ["- Problem", "der Build bricht ab."]] as const) {
      assert.equal(parseNotebook(`### 2026-12-05\n${label}: ${words}`).entries[0]!.title, words);
    }
  });
});

describe("a search result", () => {
  it("shows the words found, ignoring accents and case", () => {
    const found = (text: string, query: string) => marked(text, query).filter((part) => part.found).map((part) => part.text);
    assert.deepEqual(marked("Perché no", "perche"), [
      { text: "Perché", found: true },
      { text: " no", found: false },
    ]);
    assert.deepEqual(found("Straße und STRASSE", "strasse"), ["STRASSE"]);
    assert.deepEqual(marked("nothing here", "x"), [{ text: "nothing here", found: false }]);
    assert.equal(marked("İstanbul'da toplantı", "toplantı").map((part) => part.text).join(""), "İstanbul'da toplantı");
  });

  it("marks Korean and Japanese words too", () => {
    const found = (text: string, query: string) => marked(text, query).filter((part) => part.found).map((part) => part.text);
    assert.deepEqual(found("집 라우터 설정 메모", "라우터 설정"), ["라우터", "설정"]);
    assert.deepEqual(found("ガイドを読む", "ガイド"), ["ガイド"]);
  });

  it("is in plain words", () => {
    assert.equal(plainSnippet("## Setup - [x] Read **the** [guide](a.md) > now"), "Setup Read the guide now");
  });
});
