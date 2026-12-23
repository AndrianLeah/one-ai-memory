/** How the interface reads a note before drawing it: heading ids, rule cards, the summary on top, links to other notes. */

import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { LAYOUTS, MEMORY_LANGS } from "../src/layouts.ts";
import { groupsOf, insertLine } from "../src/sections.ts";
import { showIn } from "../web/src/i18n/translate.ts";
import { type Brief, noteLink, remarkMemory, titleFromMarkdown } from "../web/src/note-tree.ts";

after(() => showIn("en"));

/** The note's HTML with the plugin's marks, before the components of markdown.tsx. */
const html = (content: string) => renderToStaticMarkup(createElement(Markdown, { remarkPlugins: [remarkGfm, remarkMemory] }, content));
const all = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((match) => match[1]!);
const unescaped = (text: string) => text.replaceAll("&quot;", '"').replaceAll("&#x27;", "'").replaceAll("&amp;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">");
const briefOf = (content: string): Brief | null => {
  const [data] = all(html(content), /data-brief="([^"]*)"/g);
  return data ? (JSON.parse(unescaped(data)) as Brief) : null;
};

describe("the rules of a note", () => {
  it("are cards with their number, their group and their When and Why, in every language of the memory", () => {
    showIn("en");
    for (const lang of MEMORY_LANGS) {
      const { headings, labels } = LAYOUTS[lang];
      const note = `# Note\n\n## ${headings.projectRules}\n\n- Use **pnpm**. ${labels.when}: always. ${labels.why}: the lockfile.\n\n### More\n\n- Second\n\n## ${headings.status}\n\n- not a rule\n`;
      const shown = html(note);
      assert.deepEqual(all(shown, /data-n="(\d+)"/g), ["1", "2"], lang);
      assert.deepEqual(all(shown, /class="tag">([^<]*)</g), ["When: always", "Why: the lockfile"], lang);
      assert.match(shown, /Use <strong>pnpm<\/strong>\.</, lang);
      // The groups the server knows: "Add a rule" sends this name back.
      const groups = groupsOf(note).filter((group) => group.rules).map((group) => group.path);
      assert.deepEqual(all(shown, /data-group="([^"]*)"/g).map(unescaped), groups, lang);
    }
  });

  it("don't count the line a template leaves to be filled in, as the server doesn't", () => {
    showIn("en");
    const note = "# Note\n\n## Project rules\n\n- …  When: … Why: …\n- [ ] …\n- **…**\n- Use tabs.\n\n### More\n\n- …\n- Second…\n";
    const shown = html(note);
    assert.deepEqual(all(shown, /data-n="(\d+)"/g), ["1", "2"]);
    assert.equal(all(shown, /(data-rule="")/g).length, 2, "nothing to edit or delete on a placeholder");
    const numbered = groupsOf(note).flatMap((group) => group.items.map((item) => item.n));
    assert.deepEqual(numbered, [1, 2], "the numbers the server gives");
  });

  it("are the ones the server has, also under a heading that is underlined", () => {
    showIn("en");
    const notes = [
      "Site\n===\n\nProject rules\n---\n\n- One\n\n### More\n\n- Two\n\nStatus\n---\n\n- Three\n",
      "Our\nproject rules\n---\n\n- One\n",
      "## Project rules\n\n- One\n---\n- Two\n",
      "## Project rules\n\nSigned\n---\n\n- One\n",
      "## Project rules\n\n> Quoted\nwrapped\n---\n\n- One\n",
    ];
    for (const note of notes) {
      const shown = html(note);
      const groups = groupsOf(note).filter((group) => group.rules && group.items.length);
      assert.deepEqual(all(shown, /data-group="([^"]*)"/g).map(unescaped), groups.map((group) => group.path), note);
      assert.deepEqual(all(shown, /data-n="(\d+)"/g).map(Number), groups.flatMap((group) => group.items.map((item) => item.n)), note);
    }
  });

  it("are in the groups the server knows, however their headings are written", () => {
    showIn("en");
    for (const heading of ["[On Page](b.md)", "Code  style", "C\\*D", "A &amp; B", "~~Old~~", "a * b", "![Logo](x.png) Texts", "Texts ##"]) {
      const note = `## Project rules\n\n- One\n\n### ${heading}\n\n- Two\n`;
      assert.deepEqual(all(html(note), /data-group="([^"]*)"/g).map(unescaped), groupsOf(note).map((group) => group.path), heading);
    }
    for (const heading of ["## [Project rules](b.md)", " ## Project rules", "## Project  rules"]) {
      const note = `${heading}\n\n- One\n`;
      const [group] = groupsOf(note);
      assert.deepEqual([group?.rules, all(html(note), /data-n="(\d+)"/g), all(html(note), /data-group="([^"]*)"/g)], [true, ["1"], [group?.path]], heading);
    }
  });

  it("have one place for a new one in each group: after its last list, where the server puts it", () => {
    showIn("en");
    const note = "## Project rules\n\n- One\n\nThen:\n\n1. Two\n\n### More\n\n- Three\n\n### more\n\n- Four\n";
    const shown = html(note);
    assert.equal(all(shown, /(class="rules")/g).length, 4, "every list is of rules");
    assert.deepEqual(all(shown, /data-group="([^"]*)"/g).map(unescaped), ["Project rules", "Project rules › More"]);
    assert.match(shown, /<ol class="rules" data-group="Project rules">/);
    const added = insertLine(note, "projects/site.md", "New", "Project rules › more", "en");
    assert.match(added, /- Three\n- New\n/, "two groups of one name: the server knows the first");
  });

  it("keep a value written as code or in bold", () => {
    showIn("en");
    assert.deepEqual(all(html("## Rules\n\n- Use pnpm. When: `npm` is **not** needed. Why:\n"), /class="tag">([^<]*)</g), ["When: npm is not needed"]);
  });
});

describe("the summary of a project", () => {
  it("says the status, the open steps and the last decision, in every language of the memory", () => {
    for (const lang of MEMORY_LANGS) {
      const { headings } = LAYOUTS[lang];
      const note = `# Alpha\n\n## ${headings.projectRules}\n\n- One\n\n## ${headings.status}\n\n2026-12-01: Almost done.\n\n## ${headings.nextSteps}\n\n- [x] Done\n- [ ] First\n  - [ ] Its part\n- [ ] Second\n\n## ${headings.decisions}\n\n- 2026-11-01: Older\n- 2026-12-01: Newer\n`;
      assert.deepEqual(
        briefOf(note),
        {
          status: "Almost done.",
          tasks: [
            { line: 13, text: "First" },
            { line: 15, text: "Second" },
          ],
          decision: { date: "2026-12-01", text: "Newer" },
        },
        lang,
      );
    }
  });

  it("is not needed when the status is the first thing in the note", () => {
    assert.equal(briefOf("# Alpha\n\n## Status\n\nFine.\n\n## Next steps\n\n- [ ] One\n"), null);
    assert.equal(briefOf("# Alpha\n\n## Notes\n\nText.\n"), null);
  });
});

describe("a note's headings", () => {
  it("have an id each, also when two are the same or not in Latin letters", () => {
    assert.deepEqual(all(html("## État\n\n## Etat\n\n## 次のステップ\n\n## ガイド\n"), /id="([^"]*)"/g), ["s-etat", "s-etat-2", "s-次のステップ", "s-ガイド"]);
  });

  it("give the note its title", () => {
    assert.equal(titleFromMarkdown("intro\r\n# My _own_ **title**\r\ntext"), "My own title");
    assert.equal(titleFromMarkdown("## Not a title"), null);
  });
});

describe("a link in a note", () => {
  const paths = new Set(["context.md", "projects/amp.md", "projects/cathode.md", "projects/caffè.md", "vorschläge.md", "notes/a b.md", "projects/100%.md"]);
  const from = "projects/amp.md";

  it("opens the note the server means by it, encoded once", () => {
    assert.equal(noteLink("cathode.md", from, paths), "/memory/projects/cathode.md");
    assert.equal(noteLink("../context.md", from, paths), "/memory/context.md");
    assert.equal(noteLink("/projects/cathode.md", from, paths), "/memory/projects/cathode.md");
    assert.equal(noteLink("./projects/cathode.md", from, paths), "/memory/projects/cathode.md");
    assert.equal(noteLink("vorschl%C3%A4ge.md", from, paths), "/memory/vorschl%C3%A4ge.md");
    assert.equal(noteLink("projects/caff%C3%A8.md", from, paths), "/memory/projects/caff%C3%A8.md");
    assert.equal(noteLink("notes/a%20b.md", from, paths), "/memory/notes/a%20b.md");
    assert.equal(noteLink("projects/100%25.md", from, paths), "/memory/projects/100%25.md");
    assert.equal(noteLink("missing.md", from, paths), "/memory/missing.md");
  });

  it("goes to a heading, here or in the other note", () => {
    assert.equal(noteLink("#n%C3%A4chste-schritte", from, paths), "#s-nachste-schritte");
    assert.equal(noteLink("#Next steps", from, paths), "#s-next-steps");
    assert.equal(noteLink("cathode.md#Status", from, paths), "/memory/projects/cathode.md#s-status");
    assert.equal(noteLink("#", from, paths), "#");
  });

  it("is not a link between notes when it leads elsewhere", () => {
    for (const href of ["https://example.com/a.md", "//example.com/a.md", "mailto:a@b.c", "", "docs/", "a.md?raw=1", "image.png"]) assert.equal(noteLink(href, from, paths), null, href);
  });
});
