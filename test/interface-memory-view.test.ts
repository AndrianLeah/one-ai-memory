/** The memory pages as they are drawn: what a step, a rule and the editor ask of the server, and text that was left unsaved. */

import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { createElement } from "react";
import type { MemoryFile, MemoryIndex, Today } from "../src/api-types.ts";
import { addressOf } from "../web/src/api/client.ts";
import { type Draft, draftOf, keepDraft } from "../web/src/memory/draft.ts";
import { type Interface, openInterface, refused, settled } from "./interface-page.ts";

let page: Interface;
let api: typeof import("../web/src/api/index.ts");
let note: typeof import("../web/src/pages/memory/note.tsx");
let today: typeof import("../web/src/pages/memory/today.tsx");
const kept = new Map<string, string>();

before(async () => {
  page = await openInterface();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) },
  });
  api = await page.load("api/index.ts");
  note = await page.load("pages/memory/note.tsx");
  today = await page.load("pages/memory/today.tsx");
});
after(() => page.close());
beforeEach(() => kept.clear());

const CONTENT = "# Site\n\n## Project rules\n\n- Use pnpm. When: always.\n- Use tabs.\n\n## Next steps\n\n- [ ] First\n- [ ] Second\n";
const file = (over: Partial<MemoryFile> = {}): MemoryFile => ({ path: "projects/site.md", content: CONTENT, version: "v1", protected: false, ...over });
const index: MemoryIndex = {
  commit: "c1",
  proposals: 0,
  proposalsFile: "proposals.md",
  files: [{ path: "projects/site.md", title: "Site", status: null, bytes: 100, entries: 0, updated: null, updatedBy: null, protected: false }],
};
const drawNote = () => page.draw(createElement(note.Note, { path: "projects/site.md", index, edit: false }));

describe("a step", () => {
  const data: Today = {
    proposals: 0,
    contextBytes: 0,
    contextPercent: 0,
    issues: [],
    projects: [{ path: "projects/site.md", version: "v1", title: "Site", status: null, summary: null, updated: null, open: 2, next: [{ line: 9, text: "First" }, { line: 10, text: "Second" }] }],
  };
  const boxes = () => {
    const { html, props } = page.draw(createElement(today.TodayView, { index }));
    return { shown: [...html.matchAll(/aria-label="(First|Second)"( checked="")?/g)].map(([, name, checked]) => `${name}${checked ? " x" : ""}`), press: (name: string) => props({ "aria-label": name }).onChange({ target: { checked: true } }) };
  };

  it("ticked on Today is saved on the version that is shown, and goes away once it is", async () => {
    api.setCached("GET /api/today", data);
    page.asked();
    let answer = (_: unknown) => {};
    page.answer(({ route }) => (route === "POST /api/line" ? new Promise((resolve) => (answer = resolve)) : {}));
    boxes().press("First");
    await settled();
    assert.deepEqual(page.asked(), [{ route: "POST /api/line", body: { path: "projects/site.md", version: "v1", op: "tick", line: 9, done: true } }]);
    assert.deepEqual(boxes().shown, ["First x", "Second"]);
    const asksBeforeClosing = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    assert.equal(asksBeforeClosing(), true, "closing the tab would lose it");
    answer({ path: "projects/site.md", version: "v2" });
    await settled();
    await settled();
    assert.deepEqual(boxes().shown, ["Second"]);
    assert.equal(asksBeforeClosing(), false);
    page.answer(() => ({ path: "projects/site.md", version: "v3" }));
    boxes().press("Second");
    await settled();
    assert.equal(page.asked()[0]!.body.version, "v2", "the next one goes on from there");
  });

  it("that is refused is open again", async () => {
    api.setCached("GET /api/today", { ...data, projects: [{ ...data.projects[0]!, version: "v9" }] });
    page.answer(() => refused(409, "The note changed"));
    boxes().press("First");
    await settled();
    await settled();
    assert.deepEqual(boxes().shown, ["First", "Second"]);
  });
});

describe("one of two steps with the same words, when the note has changed meanwhile and one is left", () => {
  const TWINS = "# Site\n\n## Next steps\n\n- [ ] Web\n  - [ ] Write tests\n- [ ] Server\n  - [ ] Write tests\n";
  const LEFT = file({ content: "# Site\n\n## Next steps\n\n- [ ] Server\n  - [ ] Write tests\n", version: "t2" });
  /** The server refuses the version that was shown, and has the note that is left. */
  async function lines(press: () => void): Promise<unknown[]> {
    page.asked();
    page.answer(({ route, body }) => (route === "POST /api/line" ? (body.version === "t2" ? { path: "projects/site.md", version: "t3" } : refused(409, "The note changed", { conflict: true })) : LEFT));
    press();
    for (let turn = 0; turn < 4; turn++) await settled();
    return page.asked().flatMap(({ route, body }) => (route === "POST /api/line" ? [[body.version, body.line]] : []));
  }

  it("is not taken for the other on Today", async () => {
    const steps = [{ line: 4, text: "Web" }, { line: 5, text: "Write tests", twin: true as const }];
    const project = { path: "projects/site.md", version: "t1", title: "Site", status: null, summary: null, updated: null, open: 4, next: steps };
    const draw = () => {
      api.setCached("GET /api/today", { proposals: 0, contextBytes: 0, contextPercent: 0, issues: [], projects: [project] });
      return page.draw(createElement(today.TodayView, { index }));
    };
    assert.deepEqual(await lines(() => draw().props({ "aria-label": "Write tests" }).onChange({ target: { checked: true } })), [["t1", 5]]);
  });

  it("is not taken for the other on the note's page", async () => {
    api.setCached(addressOf("GET /api/file", { path: "projects/site.md" }) as "GET /api/file", file({ content: TWINS, version: "t1" }));
    const drawn = drawNote();
    const box = () => {
      const found = drawn.props({ type: "checkbox", checked: false });
      found.checked = null; // the next search finds the next one
      return found;
    };
    const [, webTests] = [box(), box()];
    assert.deepEqual(await lines(() => webTests.onChange({ target: { checked: true } })), [["t1", 5]]);
  });
});

describe("two projects that nobody has touched for long", () => {
  it("are archived at once, without one waiting for the other", async () => {
    const names = ["shop", "site"];
    api.setCached("GET /api/today", {
      proposals: 0,
      contextBytes: 0,
      contextPercent: 0,
      issues: names.map((name) => ({ kind: "stale", path: `projects/${name}.md`, days: 90 })),
      projects: names.map((name) => ({ path: `projects/${name}.md`, version: `v-${name}`, title: name, status: null, summary: null, updated: null, open: 0, next: [] })),
    } satisfies Today);
    page.asked();
    page.answer(() => new Promise(() => undefined));
    const { props } = page.draw(createElement(today.TodayView, { index }));
    const buttons = names.map(() => {
      const button = props({ type: "button", className: "link-button" });
      button.className = "found"; // the next search finds the next one
      return button;
    });
    for (const button of buttons) button.onClick();
    await settled();
    assert.deepEqual(page.asked().map(({ body }) => body.from), ["projects/shop.md", "projects/site.md"]);
  });
});

describe("text that was left unsaved", () => {
  it("is in the editor again, and is saved on the text it was made to", async () => {
    const draft: Draft = { path: "projects/site.md", editing: { base: file(), text: "# Site, longer\n", reason: "more" } };
    keepDraft(draft);
    const drawn = drawNote();
    assert.match(drawn.html, /# Site, longer\n?<\/textarea>/);
    assert.match(drawn.html, /hadn&#x27;t saved yet/);
    page.asked();
    page.answer(() => ({ path: "projects/site.md", version: "v2" }));
    drawn.props({ className: "editor" }).onSubmit({ preventDefault: () => undefined });
    await settled();
    assert.deepEqual(page.asked()[0], {
      route: "PUT /api/file",
      body: { path: "projects/site.md", content: "# Site, longer\n", version: "v1", reason: "more", allowSensitive: false },
    });
  });

  it("goes over another version of the note only at the save after the one that was refused", async () => {
    keepDraft({ path: "projects/site.md", editing: { base: file(), text: "mine\n", reason: "" } });
    const drawn = drawNote();
    page.asked();
    page.answer(({ route, body }) => {
      if (route.startsWith("GET /api/file")) return file({ content: "by an assistant\n", version: "v2" });
      return body?.version === "v2" ? { path: "projects/site.md", version: "v3" } : Response.json({ error: "The note changed", conflict: true }, { status: 409 });
    });
    const save = () => drawn.props({ className: "editor" }).onSubmit({ preventDefault: () => undefined });
    const versions = () => page.asked().flatMap(({ route, body }) => (route === "PUT /api/file" ? [body.version] : []));
    save();
    await settled();
    await settled();
    assert.deepEqual(versions(), ["v1"]);
    save();
    await settled();
    assert.deepEqual(versions(), ["v2"]);
  });

  it("of a rule is in its form again, and is saved behind a step that is being ticked, on what that left", async () => {
    api.setCached(addressOf("GET /api/file", { path: "projects/site.md" }) as "GET /api/file", file({ version: "r1" }));
    keepDraft({ path: "projects/site.md", rule: { was: "Use tabs.", group: "Project rules", rule: "Use spaces.", when: "", why: "" } });
    const drawn = drawNote();
    page.asked();
    let land = (_: unknown) => {};
    page.answer(({ route, body }) => (body?.op === "tick" ? new Promise((resolve) => (land = resolve)) : route === "POST /api/line" ? { path: "projects/site.md", version: "r3" } : {}));
    const lines = () => page.asked().flatMap(({ route, body }) => (route === "POST /api/line" ? [[body.op, body.version, body.line]] : []));
    drawn.props({ type: "checkbox", checked: false }).onChange({ target: { checked: true } });
    drawn.props({ className: "rule-form" }).onSubmit({ preventDefault: () => undefined });
    await settled();
    assert.deepEqual(lines(), [["tick", "r1", 9]]);
    land({ path: "projects/site.md", version: "r2" });
    await settled();
    await settled();
    assert.deepEqual(lines(), [["change", "r2", 5]]);
  });

  it("of a rule is on the page at once when it is saved, and can be changed again from there", async () => {
    api.setCached(addressOf("GET /api/file", { path: "projects/site.md" }) as "GET /api/file", file({ version: "s1" }));
    keepDraft({ path: "projects/site.md", rule: { was: "Use tabs.", group: "Project rules", rule: "Use spaces.", when: "", why: "" } });
    const drawn = drawNote();
    kept.clear();
    page.answer(({ route }) => (route === "POST /api/line" ? { path: "projects/site.md", version: "s2", content: CONTENT.replace("Use tabs.", "Use spaces.") } : new Promise(() => undefined)));
    drawn.props({ className: "rule-form" }).onSubmit({ preventDefault: () => undefined });
    await settled();
    await settled();
    const { html } = drawNote();
    assert.match(html, /Use spaces\./);
    assert.doesNotMatch(html, /Use tabs\./);
  });

  it("of another note stays where it is", () => {
    keepDraft({ path: "context.md", editing: { base: file({ path: "context.md" }), text: "x", reason: "" } });
    assert.doesNotMatch(drawNote().html, /<textarea/);
    assert.ok(draftOf("context.md"));
  });
});
