/** Settings: what each control asks the server to change, and what the page shows after the answer. */

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, describe, it } from "node:test";
import { createElement } from "react";
import type { SemanticStatus, Settings } from "../src/api-types.ts";
import { type Change, createFiller, goesOn, inTurn, sendPath } from "../web/src/pages/settings/change.ts";
import { type Interface, openInterface, settled } from "./interface-page.ts";

let page: Interface;
before(async () => {
  page = await openInterface("https://memory.example/settings");
});
after(() => page?.close());

const SETTINGS: Settings = {
  protectedPaths: ["context.md", "private/"],
  blockSensitive: true,
  semanticSearch: true,
  noteSizeLimit: 16 * 1024,
  noteSizeMode: "warn",
  source: "saved",
  repo: "me/memory",
  branch: "main",
  lastChange: null,
  access: { kind: "token" },
  tokenExpiresAt: null,
  sensitiveExceptions: [],
};

async function open(settings: Settings = SETTINGS) {
  const { setCached } = await page.load<typeof import("../web/src/api/index.ts")>("api/index.ts");
  const { SettingsPage } = await page.load<typeof import("../web/src/pages/settings.tsx")>("pages/settings.tsx");
  setCached("GET /api/settings", settings);
  page.asked();
  return page.draw(createElement(SettingsPage));
}
const changes = () => page.asked().filter((asked) => asked.route === "PUT /api/settings").map((asked) => asked.body);

describe("a control of Settings", () => {
  it("changes its own setting only: the others may have changed on another device since the page read them", async () => {
    const { props } = await open();
    props({ role: "switch", "aria-label": "Keep out passwords and cards" }).onClick();
    await settled();
    assert.deepEqual(changes(), [{ blockSensitive: false }]);

    props({ role: "switch", "aria-label": "Find with other words too" }).onClick();
    await settled();
    assert.deepEqual(changes(), [{ semanticSearch: false }]);

    props({ role: "radio", children: "Block it" }).onClick();
    await settled();
    assert.deepEqual(changes(), [{ noteSizeMode: "refuse" }]);
  });

  it("takes one path out of the protected ones, whatever the list on the server is by now", async () => {
    const { RemoveProtection } = await page.load<typeof import("../web/src/pages/settings/protected-paths.tsx")>("pages/settings/protected-paths.tsx");
    const { props } = page.draw(createElement(RemoveProtection, { settings: SETTINGS, path: "private/", onClose: () => undefined }));
    props({ tag: "button", children: "Remove protection" }).onClick();
    await settled();
    assert.deepEqual(changes(), [{ removeProtected: ["private/"] }]);
  });

  it("shows what the server saved, at once", async () => {
    const { props } = await open();
    page.answer(() => ({ protectedPaths: ["context.md", "private/", "rules/"], blockSensitive: false, semanticSearch: true, noteSizeLimit: 16 * 1024, noteSizeMode: "warn" }));
    props({ role: "switch", "aria-label": "Keep out passwords and cards" }).onClick();
    await settled();
    assert.deepEqual(page.asked().map((asked) => asked.route), ["PUT /api/settings"]);
    const { SettingsPage } = await page.load<typeof import("../web/src/pages/settings.tsx")>("pages/settings.tsx");
    const now = page.draw(createElement(SettingsPage));
    assert.equal(now.props({ role: "switch", "aria-label": "Keep out passwords and cards" })["aria-checked"], false);
    assert.match(now.html, /rules\//, "a path protected from another device meanwhile");
    assert.match(now.html, /me\/memory/, "the rest of the page stays");
  });
});

describe("the access to GitHub", () => {
  it("opens Settings only when its end is near or past, and only for a personal token", async () => {
    const { accessEnd } = await page.load<typeof import("../web/src/pages/settings/where.tsx")>("pages/settings/where.tsx");
    const inDays = (days: number) => new Date(Date.now() + days * 86_400_000 + 3_600_000).toISOString();
    const days = (tokenExpiresAt: string | null, access: Settings["access"] = { kind: "token" }) => accessEnd({ ...SETTINGS, access, tokenExpiresAt })?.days ?? null;
    assert.equal(days(null), null);
    assert.equal(days(inDays(40)), null);
    assert.ok(days(inDays(5))! >= 5);
    assert.ok(days(inDays(-3))! <= 0, "past");
  });
});

describe("settings changed one right after the other", () => {
  it("are saved one at a time, so that neither is lost, and a refused one doesn't stop the next", async () => {
    // As the server does it: reads them, changes them, writes them back.
    let stored: Change = { semanticSearch: true, noteSizeMode: "warn", blockSensitive: true };
    const save = inTurn(async (change: Change) => {
      const before = stored;
      await settled();
      if (change.noteSizeLimit === 0) throw new Error("refused");
      return (stored = { ...before, ...change });
    });
    const saved = await Promise.allSettled([save({ semanticSearch: false }), save({ noteSizeLimit: 0 }), save({ noteSizeMode: "refuse" })]);
    assert.deepEqual(saved.map(({ status }) => status), ["fulfilled", "rejected", "fulfilled"]);
    assert.deepEqual(stored, { semanticSearch: false, noteSizeMode: "refuse", blockSensitive: true });
  });
});

describe("a path to protect", () => {
  it("is sent without the spaces around it; the field closes once it is protected", async () => {
    const sent: string[] = [];
    assert.deepEqual(await sendPath(" rules/ ", async (path) => sent.push(path) > 0), { open: false, typed: "" });
    assert.deepEqual(sent, ["rules/"]);
  });

  it("stays in the open field when the server refuses it, to be corrected", async () => {
    assert.deepEqual(await sendPath("../rules", async () => false), { open: true, typed: "../rules" });
  });

  it("is not sent when nothing was typed: the field closes", async () => {
    const send = async () => assert.fail("nothing to send");
    assert.equal((await sendPath("  ", send)).open, false);
  });
});

describe("the index of search by meaning", () => {
  it("is filled step by step until it is ready, and not over and over once a step failed", () => {
    const index = { indexed: 64, total: 200, failedAt: null };
    assert.equal(goesOn({ ...index, state: "filling" }), true);
    assert.equal(goesOn({ ...index, state: "filling", error: null }), true);
    assert.equal(goesOn({ ...index, state: "filling", error: "failed" }), false);
    for (const state of ["ready", "paused", "off", "unavailable"] as const) assert.equal(goesOn({ ...index, state }), false, state);
  });
});

describe("a status of the index that changes while a step is on its way", () => {
  const STATUS: SemanticStatus = { state: "filling", indexed: 0, total: 200, failedAt: null };
  const moment = () => new Promise((resolve) => setTimeout(resolve, 5));

  it("does not start a second step: the one on its way answers", async () => {
    const answers: Array<(status: SemanticStatus) => void> = [];
    const shown: number[] = [];
    const fillOn = createFiller(() => new Promise((resolve) => answers.push(resolve)), 0);
    const show = ({ indexed }: SemanticStatus) => shown.push(indexed);
    const leave = fillOn(STATUS, show);
    await moment();
    leave!();
    fillOn({ ...STATUS, indexed: 10 }, show);
    await moment();
    assert.equal(answers.length, 1);
    answers[0]!({ ...STATUS, indexed: 64 });
    await moment();
    assert.deepEqual(shown, [64]);
    fillOn({ ...STATUS, indexed: 64 }, show);
    await moment();
    assert.equal(answers.length, 2, "then the next step");
  });

  it("asks again after a step that failed, and shows nothing for it", async () => {
    let asked = 0;
    let shown = 0;
    const fillOn = createFiller(async () => {
      asked++;
      throw new Error("offline");
    }, 0);
    fillOn(STATUS, () => shown++);
    await moment();
    fillOn(STATUS, () => shown++);
    await moment();
    assert.equal(asked, 2);
    assert.equal(shown, 0);
  });
});

describe("how to add a language", () => {
  it("names the file that holds the list of languages", async () => {
    const { AddLanguageDialog } = await page.load<typeof import("../web/src/pages/settings/appearance.tsx")>("pages/settings/appearance.tsx");
    const { html } = page.draw(createElement(AddLanguageDialog, { open: true, onClose: () => undefined }));
    const file = /web\/src\/i18n\/\w+\.ts/.exec(html)?.[0];
    assert.ok(file, "a file is named");
    assert.match(await readFile(new URL(`../${file}`, import.meta.url), "utf8"), /export const LANGUAGES\b/);
  });
});
