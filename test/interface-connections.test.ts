/** Connections: what a connection sees and does, and what its dialogs ask the server. */

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createElement } from "react";
import type { Connection, MemoryIndex } from "../src/api-types.ts";
import { folderChoices, OUTSIDE } from "../web/src/pages/connections/folders.ts";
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

describe("the access dialog", () => {
  it("lists and ticks a folder that no longer exists, and says so", async () => {
    const { setCached } = await page.load<typeof import("../web/src/api/index.ts")>("api/index.ts");
    const { AccessDialog } = await page.load<typeof import("../web/src/pages/connections/access-dialog.tsx")>("pages/connections/access-dialog.tsx");
    setCached("GET /api/memory", { files: [{ path: "projects/home.md" }] } as MemoryIndex);
    const connection = { ...CONNECTION, folders: ["old/", "projects/"] };
    const { html } = page.draw(createElement(AccessDialog, { open: true, onClose: () => undefined, connection }));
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
  const draw = async (name: "RenameDialog" | "RevokeDialog" | "AccessDialog", onClose: () => void) => {
    const dialogs = {
      ...(await page.load<typeof import("../web/src/pages/connections/dialogs.tsx")>("pages/connections/dialogs.tsx")),
      ...(await page.load<typeof import("../web/src/pages/connections/access-dialog.tsx")>("pages/connections/access-dialog.tsx")),
    };
    page.asked();
    return page.draw(createElement(dialogs[name], { open: true, onClose, connection: CONNECTION }));
  };

  it("close once the server has done it", async () => {
    let closed = 0;
    page.answer(() => ({ ok: true }));
    const { props } = await draw("RevokeDialog", () => closed++);
    props({ tag: "button", children: "Revoke" }).onClick();
    await settled();
    assert.deepEqual(page.asked(), [{ route: "POST /api/connections/revoke", body: { id: "oauth:g1" } }]);
    assert.equal(closed, 1);
  });

  it("stay open when saving fails, with the reason in a message", async () => {
    const { currentToasts } = await page.load<typeof import("../web/src/toast.ts")>("toast.ts");
    let closed = 0;
    page.answer(() => refused(503, "GitHub is unreachable"));
    const { props } = await draw("AccessDialog", () => closed++);
    props({ tag: "button", children: "Save" }).onClick();
    await settled();
    assert.deepEqual(page.asked().map((asked) => asked.route), ["POST /api/connections/access"]);
    assert.deepEqual([closed, currentToasts().at(-1)?.message], [0, "GitHub is unreachable"]);
  });

  it("ask nothing when the name is the one it has", async () => {
    let closed = 0;
    const { props } = await draw("RenameDialog", () => closed++);
    props({ tag: "form" }).onSubmit({ preventDefault: () => undefined });
    await settled();
    assert.deepEqual([page.asked(), closed], [[], 1]);
  });
});
