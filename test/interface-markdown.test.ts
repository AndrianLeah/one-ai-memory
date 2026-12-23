/**
 * Notes as the page draws them, with the real component (web/src/markdown.tsx) through Vite, as in the build.
 * A note can hold anything an assistant copied from the web: none of it may run or load by itself.
 */

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { placeOf, startRule } from "../web/src/memory/rule.ts";
import { type Interface, openInterface } from "./interface-page.ts";

type MarkdownModule = typeof import("../web/src/markdown.tsx");

let page: Interface;
let view: MarkdownModule;

before(async () => {
  page = await openInterface("https://memory.example/memory/projects/site.md");
  view = await page.load("markdown.tsx");
});
after(() => page?.close());

const place = { path: "projects/site.md", paths: new Set(["context.md", "projects/site.md", "projects/a b.md", "journal/2026-12.md"]) };
const draw = (content: string, edit: import("../web/src/markdown.tsx").NoteEdit | null = null) =>
  renderToStaticMarkup(
    createElement(
      view.NotePlaceContext.Provider,
      { value: place },
      createElement(view.NoteEditContext.Provider, { value: edit }, createElement(view.MarkdownView, { content })),
    ),
  );
const linksIn = (html: string) => [...html.matchAll(/<a [^>]*?href="([^"]*)"/g)].map((match) => match[1]!);

describe("a note with hostile text", () => {
  const HOSTILE = [
    "<script>alert(1)</script>",
    'text <script src="https://evil.example/x.js"></script> text',
    '<img src="x" onerror="alert(1)">',
    '<svg onload="alert(1)"></svg>',
    '<iframe src="https://evil.example"></iframe>',
    '<a href="javascript:alert(1)">click</a>',
    '<style>body{background:url("https://evil.example")}</style>',
    '- [ ] <input autofocus onfocus="alert(1)">',
    '## Status\n\n<img src="x" onerror="alert(1)">',
    '## Project rules\n\n- <b onclick="alert(1)">x</b>. When: <img src="x" onerror="alert(1)">',
  ];
  it("shows raw HTML as text, or not at all", () => {
    for (const text of HOSTILE) {
      const html = draw(text);
      const tags = [...html.matchAll(/<([a-z][a-z0-9]*)\b([^>]*)>/g)];
      for (const [tag, name, attributes] of tags) {
        assert.ok(!["script", "img", "iframe", "style", "b"].includes(name!), `${text} → ${tag}`);
        assert.doesNotMatch(attributes!.replace(/"[^"]*"/g, '""'), /\son\w+=/, `${text} → ${tag}`);
      }
      assert.doesNotMatch(html, /javascript:[^<]*"/, text);
    }
  });

  it("opens no script from a link, however it is written", () => {
    const links = [
      "[x](javascript:alert(1))",
      "[x](JaVaScRiPt:alert(1))",
      "[x](<java\nscript:alert(1)>)",
      "[x](&#106;avascript:alert(1))",
      "[x](data:text/html,<script>alert(1)</script>)",
      "[x](vbscript:msgbox(1))",
      "[x][1]\n\n[1]: javascript:alert(1)",
      "<javascript:alert(1)>",
    ];
    for (const text of links) for (const href of linksIn(draw(text))) assert.doesNotMatch(href, /^\s*(?:javascript|data|vbscript):/i, `${text} → ${href}`);
  });

  it("loads no remote picture: it shows where the picture is instead", () => {
    const html = draw("![a cat](https://evil.example/pixel.png)");
    assert.doesNotMatch(html, /<img/);
    assert.match(html, /a cat/);
  });
});

describe("a note's links", () => {
  it("open the note they name, from the memory's root or from the note's own folder", () => {
    assert.deepEqual(linksIn(draw("[1](context.md) [2](../context.md) [3](a%20b.md) [4](projects/a%20b.md) [5](/journal/2026-12.md)")), [
      "/memory/context.md",
      "/memory/context.md",
      "/memory/projects/a%20b.md",
      "/memory/projects/a%20b.md",
      "/memory/journal/2026-12.md",
    ]);
  });

  it("go to a heading, here or in the other note", () => {
    const html = draw("## Próximos pasos\n\n[here](#pr%C3%B3ximos-pasos) [there](../context.md#Global%20rules)");
    assert.match(html, /<h2 id="s-proximos-pasos"/);
    assert.deepEqual(linksIn(html), ["#s-proximos-pasos", "/memory/context.md#s-global-rules"]);
  });

  it("open other sites in a new tab, and say so", () => {
    const html = draw("[docs](https://example.com/a.md)");
    assert.match(html, /<a href="https:\/\/example\.com\/a\.md" target="_blank" rel="noopener noreferrer">docs<span class="sr-only"> [^<]+<\/span><\/a>/);
  });
});

const edit = { editing: null, setEditing: () => undefined, asked: () => undefined, toggleTask: () => undefined, ruleForm: () => null };

describe("a rule's form", () => {
  it("is drawn in every place its text can go on in, however the heading above is written", () => {
    for (const heading of ["On Page", "[On Page](b.md)", "Code  style", "C\\*D", "A &amp; B", "~~Old~~", "a * b", "<b>Texts</b>"]) {
      const content = `# Site\n\n## Project rules\n\n- Zero.\n\n### ${heading}\n\n- One.\n- Two.\n`;
      const rule = startRule("line:9", content)!;
      for (const draft of [rule, { ...rule, was: "Gone." }, { ...rule, was: "Gone.", group: "Gone" }, { ...rule, was: null }]) {
        const editing = placeOf(draft, content)!;
        assert.match(draw(content, { ...edit, editing, ruleForm: () => "the form" }), /the form/, `${heading}: ${editing}`);
      }
    }
  });
});

describe("a note's tasks", () => {
  it("are named after their own words, and only the page that can save them lets them be ticked", () => {
    const note = "- [ ] Parent\n  - [x] Child";
    assert.match(draw(note), /<input type="checkbox" aria-label="Parent" disabled=""\/>[\s\S]*<input type="checkbox" aria-label="Child" disabled="" checked=""\/>/);
    const editable = draw(note, edit);
    assert.match(editable, /aria-label="Parent"/);
    assert.doesNotMatch(editable, /disabled/);
  });
  it("show what was asked of them while it is being saved, in the summary too", () => {
    const note = "# Site\n\n## Rules\n\n- One.\n\n## Next steps\n\n- [ ] First\n- [ ] Second\n";
    const html = draw(note, { ...edit, asked: (line) => (line === 8 ? true : undefined) });
    const boxes = [...html.matchAll(/<input type="checkbox" aria-label="(\w+)"( checked="")?\/>/g)].map(([, name, checked]) => `${name}${checked ? " x" : ""}`);
    assert.deepEqual(boxes, ["First x", "Second", "First x", "Second"]);
  });
});
