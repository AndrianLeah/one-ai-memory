/** Assistants: what a connection sees and does, how it is doing, and what its dialogs ask the server. */

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createElement } from "react";
import type { Connection, MemoryIndex } from "../src/api-types.ts";
import { accessOf, sameAccess, savedAs } from "../web/src/pages/connections/access.ts";
import { folderChoices, OUTSIDE } from "../web/src/pages/connections/folders.ts";
import { stateOf, toFixFirst } from "../web/src/pages/connections/state.ts";
import { summaryOf } from "../web/src/pages/connections/words.ts";
import { type Interface, openInterface, refused, settled } from "./interface-page.ts";

let page: Interface;
before(async () => {
  page = await openInterface("https://memory.example/connections");
});
after(() => page?.close());

const CONNECTION: Connection = {
  id: "oauth:g1",
  kind: "oauth",
  label: "Claude",
  clientName: "Claude",
  mode: "write",
  folders: null,
  canWrite: true,
  createdAt: "2026-12-01T10:00:00Z",
  lastUsed: null,
  lastLoaded: null,
  activity: [],
  chats: { chats: 0, loaded: 0, first: 0, saved: 0 },
};

describe("the folders a connection can be given", () => {
  const NOTES = ["context.md", "projects/work/atlas.md", "projects/home.md", "bookmarks/tools.md"];
  const names = (choices: ReturnType<typeof folderChoices>) => choices.map(({ folder }) => folder);

  it("are the memory's, at every depth, after the notes outside folders", () => {
    assert.deepEqual(names(folderChoices(NOTES, [])), [OUTSIDE, "bookmarks/", "projects/", "projects/work/"]);
  });

  it("keep one that was renamed or emptied since, marked, so that it can be taken away", () => {
    const choices = folderChoices(NOTES, [OUTSIDE, "projects/", "old work/"]);
    assert.deepEqual(names(choices), [OUTSIDE, "bookmarks/", "old work/", "projects/", "projects/work/"]);
    assert.deepEqual(choices.filter(({ gone }) => gone), [{ folder: "old work/", gone: true }]);
  });

  it("are the ones it already has while the memory loads, with none called missing", () => {
    assert.deepEqual(folderChoices(undefined, ["projects/"]), [
      { folder: OUTSIDE, gone: false },
      { folder: "projects/", gone: false },
    ]);
  });
});

describe("how a connection is doing", () => {
  const doing = (label: string, chats: number, loaded: number, lastUsed: string | null = "2026-12-20T10:00:00Z"): Connection => ({
    ...CONNECTION,
    label,
    lastUsed,
    chats: { ...CONNECTION.chats, chats, loaded },
  });

  it("asks for a hand when more than one chat in ten starts without the rules", () => {
    assert.equal(stateOf(doing("a", 10, 9)), "works");
    assert.equal(stateOf(doing("a", 10, 8)), "rules");
    assert.equal(stateOf(doing("a", 0, 0)), "works");
    assert.equal(stateOf(doing("a", 0, 0, null)), "unused");
  });

  it("puts the ones that need a hand first, the rest as they come", () => {
    const names = toFixFirst([doing("a", 1, 1), doing("b", 4, 0), doing("c", 0, 0), doing("d", 9, 1)]).map(({ label }) => label);
    assert.deepEqual(names, ["b", "d", "a", "c"]);
  });

  it("is summed up in a line: how many work, and which one needs a hand", () => {
    assert.match(summaryOf([doing("Claude", 1, 1), doing("Codex", 2, 2), doing("ChatGPT", 4, 0)]), /2 .*ChatGPT/);
    assert.doesNotMatch(summaryOf([doing("Claude", 1, 1)]), /Claude/);
  });
});

describe("the access of a connection", () => {
  it("is saved only when it changes: the order of the folders doesn't count, nor do ticks behind All", () => {
    const some = accessOf({ mode: "write", folders: ["a/", "b/"] });
    assert.equal(sameAccess({ ...some, folders: ["b/", "a/"] }, some), true);
    assert.equal(sameAccess({ ...some, folders: ["a/"] }, some), false);
    assert.equal(sameAccess({ ...some, mode: "read" }, some), false);
    assert.equal(sameAccess({ ...some, some: false }, some), false);
    const all = accessOf({ mode: "write", folders: null });
    assert.equal(sameAccess({ ...all, folders: ["a/"] }, all), true);
    assert.deepEqual(savedAs({ ...some, some: false }), { mode: "write", folders: null });
  });

  it("offers Save only once something changed", async () => {
    const { AccessForm } = await page.load<typeof import("../web/src/pages/connections/access-form.tsx")>("pages/connections/access-form.tsx");
    const { html } = page.draw(createElement(AccessForm, { connection: CONNECTION }));
    assert.doesNotMatch(html, />Save</);
  });

  it("lists and ticks a folder that no longer exists, and says so", async () => {
    const { setCached } = await page.load<typeof import("../web/src/api/index.ts")>("api/index.ts");
    const { AccessForm } = await page.load<typeof import("../web/src/pages/connections/access-form.tsx")>("pages/connections/access-form.tsx");
    setCached("GET /api/memory", { files: [{ path: "projects/home.md" }] } as MemoryIndex);
    const connection = { ...CONNECTION, folders: ["old/", "projects/"] };
    const { html } = page.draw(createElement(AccessForm, { connection }));
    const list = html.slice(html.indexOf('<ul class="folder-list">'), html.indexOf("</ul>"));
    const lines = list.split("<li>").slice(1).map((line) => ({ ticked: line.includes("checked"), text: line.replace(/<[^>]+>/g, "").trim() }));
    assert.deepEqual(lines, [
      { ticked: false, text: "Notes outside folders" },
      { ticked: true, text: "old/ no longer exists" },
      { ticked: true, text: "projects/" },
    ]);
  });
});

describe("a connection's dialogs", () => {
  const draw = async (name: "RenameDialog" | "RevokeDialog", onClose: () => void) => {
    const dialogs = await page.load<typeof import("../web/src/pages/connections/dialogs.tsx")>("pages/connections/dialogs.tsx");
    page.asked();
    return page.draw(createElement(dialogs[name], { open: true, onClose, connection: CONNECTION }));
  };

  it("close once the server has done it", async () => {
    let closed = 0;
    page.answer(() => ({ ok: true }));
    const { props } = await draw("RevokeDialog", () => closed++);
    props({ tag: "button", children: "Disconnect" }).onClick();
    await settled();
    assert.deepEqual(page.asked(), [{ route: "POST /api/connections/revoke", body: { id: "oauth:g1" } }]);
    assert.equal(closed, 1);
  });

  it("say why when the server couldn't, and stay on the page", async () => {
    const { currentToasts } = await page.load<typeof import("../web/src/toast.ts")>("toast.ts");
    let left = 0;
    page.answer(() => refused(503, "GitHub is unreachable"));
    const { RevokeDialog } = await page.load<typeof import("../web/src/pages/connections/dialogs.tsx")>("pages/connections/dialogs.tsx");
    page.asked();
    const { props } = page.draw(createElement(RevokeDialog, { open: true, onClose: () => undefined, connection: CONNECTION, onRevoked: () => left++ }));
    props({ tag: "button", children: "Disconnect" }).onClick();
    await settled();
    assert.deepEqual(page.asked().map((asked) => asked.route), ["POST /api/connections/revoke"]);
    assert.deepEqual([left, currentToasts().at(-1)?.message], [0, "GitHub is unreachable"]);
  });

  it("ask nothing when the name is the one it has", async () => {
    let closed = 0;
    const { props } = await draw("RenameDialog", () => closed++);
    props({ tag: "form" }).onSubmit({ preventDefault: () => undefined });
    await settled();
    assert.deepEqual([page.asked(), closed], [[], 1]);
  });
});
