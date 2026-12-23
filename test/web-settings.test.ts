/** Settings, which also change what assistants may do, and the search by meaning. */

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { QUIET_MS } from "../src/semantic/refresh.ts";
import { fakeEmbedder, searchEngine } from "./helpers.ts";
import { github, kv, mcpCall, openMemory, PROPOSALS, useSemantic, web } from "./web-memory.ts";

beforeEach(openMemory);

describe("settings", () => {
  it("change what assistants may do, at once", async () => {
    const before = await web("GET", "/api/settings");
    assert.deepEqual([before.data.protectedPaths, before.data.blockSensitive, before.data.source], [["context.md"], true, "default"]);

    const saved = await web("PUT", "/api/settings", { protectedPaths: ["context.md", "Regole/"], blockSensitive: false });
    assert.deepEqual(saved.data, { protectedPaths: ["context.md", "regole/"], blockSensitive: false, semanticSearch: true, noteSizeLimit: 16 * 1024, noteSizeMode: "warn" });

    const blocked = await mcpCall("memory_append", { path: "regole/codice.md", text: "x", reason: "Prova" });
    assert.equal(blocked.isError, true);
    assert.match(blocked.text, /protected/);
    const sensitive = await mcpCall("memory_write", { path: "conto.md", content: "IBAN IT60X0542811101000000123456", reason: "Conto" });
    assert.equal(sensitive.isError, false, sensitive.text);
    assert.match(github.commits[0]!.message, /Sensitive-data check disabled in settings: an IBAN$/);

    const after = await web("GET", "/api/settings");
    assert.equal(after.data.sensitiveExceptions.length, 1);
    assert.equal(after.data.source, "saved");
    const refused = await web("PUT", "/api/settings", { protectedPaths: ["../x"], blockSensitive: true }, { "X-OAM-Lang": "it" });
    assert.deepEqual([refused.status, refused.data.error], [400, "Percorso non valido: «../x». Usa per esempio context.md oppure regole/."]);
    const english = await web("PUT", "/api/settings", { protectedPaths: ["../x"], blockSensitive: true }, { "X-OAM-Lang": "en" });
    assert.equal(english.data.error, "Invalid path: “../x”. Use for example context.md or rules/.");
  });

  it("the size per note: a warning by default, or refused past it for assistants", async () => {
    const paths = ["context.md"];
    const before = (await web("GET", "/api/settings")).data;
    assert.deepEqual([before.noteSizeLimit, before.noteSizeMode], [16 * 1024, "warn"]);
    const tooSmall = await web("PUT", "/api/settings", { protectedPaths: paths, blockSensitive: true, noteSizeLimit: 100, noteSizeMode: "refuse" }, { "X-OAM-Lang": "en" });
    assert.deepEqual([tooSmall.status, tooSmall.data.error], [400, "The limit per note goes from 1 to 195 KB."]);
    assert.equal((await web("PUT", "/api/settings", { protectedPaths: paths, blockSensitive: true, noteSizeMode: "never" })).status, 400);

    // Warn, as before: the note is saved and listed under Needs care, past the owner's limit.
    const big = `# Grande\n\n${"x".repeat(3000)}\n\nFine.\n`;
    await web("PUT", "/api/settings", { protectedPaths: paths, blockSensitive: true, noteSizeLimit: 2048, noteSizeMode: "warn" });
    assert.equal((await mcpCall("memory_write", { path: "grande.md", content: big, reason: "Grande" })).isError, false);
    const warned = (await mcpCall("memory_context", {})).text;
    assert.match(warned, /- grande\.md is 3 KB: move the rarely needed parts/);
    assert.doesNotMatch(warned, /is refused/);
    assert.deepEqual((await web("GET", "/api/today")).data.issues.filter((i: { kind: string }) => i.kind === "noteLarge"), [{ kind: "noteLarge", path: "grande.md", kb: 3 }]);

    // Refuse: an assistant can't take a note past the limit, nor grow one already past it, but can shrink it.
    await web("PUT", "/api/settings", { protectedPaths: paths, blockSensitive: true, noteSizeLimit: 2048, noteSizeMode: "refuse" });
    assert.match((await mcpCall("memory_context", {})).text, /A write that takes a note past 2 KB is refused\./);
    const created = await mcpCall("memory_write", { path: "altra.md", content: big, reason: "Altra" });
    assert.equal(created.isError, true);
    assert.match(created.text, /^Refused: "altra\.md" would be 2\.9 KB, and the owner of this memory limits notes to 2 KB\. Split it/);
    assert.equal((await mcpCall("memory_append", { path: "grande.md", text: "Ancora una riga.", reason: "Aggiunge" })).isError, true);
    assert.equal((await mcpCall("memory_edit", { path: "grande.md", old_text: "Fine.", new_text: "Fine, e altro.", reason: "Allunga" })).isError, true);
    const shrunk = await mcpCall("memory_edit", { path: "grande.md", old_text: "x".repeat(3000), new_text: "x".repeat(2500), reason: "Accorcia" });
    assert.equal(shrunk.isError, false, shrunk.text);
    assert.equal((await mcpCall("memory_append", { path: "piccola.md", text: "Una riga.", reason: "Piccola" })).isError, false);
    // The owner's own saves are not limited.
    assert.equal((await web("PUT", "/api/file", { path: "terza.md", content: big })).status, 200);

    // A page that doesn't know the setting keeps it as it was.
    await web("PUT", "/api/settings", { protectedPaths: paths, blockSensitive: false });
    const kept = (await web("GET", "/api/settings")).data;
    assert.deepEqual([kept.noteSizeLimit, kept.noteSizeMode, kept.blockSensitive], [2048, "refuse", false]);
  });

  it("says when they can't be read or saved, and never saves the defaults over them", async () => {
    await web("PUT", "/api/settings", { blockSensitive: false });
    kv.failing.add("get settings");
    const unread = await web("PUT", "/api/settings", { semanticSearch: false });
    assert.deepEqual([unread.status, unread.data.code], [503, "storageFailed"]);
    kv.failing.clear();
    kv.failing.add("put settings");
    const unsaved = await web("PUT", "/api/settings", { semanticSearch: false });
    assert.deepEqual([unsaved.status, unsaved.data.code], [503, "storageFailed"]);
    kv.failing.clear();
    const { data } = await web("GET", "/api/settings");
    assert.deepEqual([data.blockSensitive, data.semanticSearch], [false, true]);
  });

  it("changes one thing at a time and leaves the rest as it is", async () => {
    await web("PUT", "/api/settings", { addProtected: ["Regole/"] });
    const semantic = await web("PUT", "/api/settings", { semanticSearch: false });
    assert.deepEqual(semantic.data, { protectedPaths: ["context.md", "regole/"], blockSensitive: true, semanticSearch: false, noteSizeLimit: 16_384, noteSizeMode: "warn" });
    const removed = await web("PUT", "/api/settings", { removeProtected: ["regole/"] });
    assert.deepEqual(removed.data.protectedPaths, ["context.md"]);
    for (const wrong of [{ blockSensitive: "no" }, { addProtected: "private/" }, { protectedPaths: [1] }, { noteSizeMode: "ask" }]) {
      assert.equal((await web("PUT", "/api/settings", wrong)).status, 400, JSON.stringify(wrong));
    }
  });

  it("protects any note that is there, whatever its name, until the owner says otherwise", async () => {
    const names = ["regole/così.md".normalize("NFD"), "regole/Rules & style.md"];
    for (const name of names) github.externalEdit(name, "# Regole\n");
    const saved = await web("PUT", "/api/settings", { addProtected: names });
    assert.deepEqual(saved.data.protectedPaths, ["context.md", "regole/così.md", "regole/rules & style.md"]);
    const listed = (await web("GET", "/api/memory")).data.files.filter((file: { path: string }) => names.includes(file.path));
    assert.deepEqual(listed.map((file: { protected: boolean }) => file.protected), [true, true]);
    for (const path of names) {
      const refused = await mcpCall("memory_append", { path, text: "x", reason: "Prova" });
      assert.match(refused.text, /is protected/, path);
    }
    assert.equal((await web("PUT", "/api/settings", { addProtected: ["regole/none & else.md"] })).status, 400);
    assert.equal((await web("PUT", "/api/settings", { protectedPaths: saved.data.protectedPaths })).status, 200, "the list as it is can be saved again");
    github.externalCommit({ [names[1]!]: null });
    assert.deepEqual((await web("PUT", "/api/settings", { removeProtected: ["regole/rules & style.md"] })).data.protectedPaths, ["context.md", "regole/così.md"]);
  });

  it("past the size per note, assistants can still send proposals", async () => {
    await web("PUT", "/api/settings", { protectedPaths: ["context.md"], blockSensitive: true, noteSizeLimit: 1024, noteSizeMode: "refuse" });
    github.externalEdit("proposte.md", `${PROPOSALS}\n${"### 2026-12-04 · Claude\n\n- Regola: Una regola.\n\n".repeat(30)}`, "Molte proposte");
    const sent = await mcpCall("memory_append", { path: "proposte.md", text: "- Regola: Usa pnpm.", reason: "Propone" });
    assert.equal(sent.isError, false, sent.text);
  });

  it("search by meaning: on by default, says when Workers AI is missing", async () => {
    assert.equal((await web("GET", "/api/settings")).data.semanticSearch, true);
    const status = await web("GET", "/api/semantic");
    assert.deepEqual([status.data.state, status.data.indexed], ["unavailable", 0]);
    assert.ok(status.data.total > 0);
  });

  it("reports when the GitHub token expires", async () => {
    github.tokenExpiration = "2026-12-15 00:00:00 UTC";
    const { data } = await web("GET", "/api/settings");
    assert.equal(data.tokenExpiresAt, "2026-12-15T00:00:00.000Z");
    assert.equal(data.repo, github.repo);
  });
});

describe("search by meaning", () => {
  beforeEach(() => {
    useSemantic({ engine: searchEngine(), embed: fakeEmbedder().embed });
  });
  afterEach(() => {
    useSemantic(undefined);
  });

  it("fills from Settings, follows changes, and finds notes that share no word with the query", async () => {
    const start = await web("GET", "/api/semantic");
    assert.equal(start.data.state, "filling");
    for (let i = 0; i < 5 && (await web("GET", "/api/semantic")).data.state !== "ready"; i++) await web("POST", "/api/semantic/fill");
    const ready = await web("GET", "/api/semantic");
    assert.deepEqual([ready.data.state, ready.data.indexed], ["ready", ready.data.total]);

    // A note written by an assistant enters the index once the memory has been quiet for two minutes.
    mock.timers.enable({ apis: ["Date"], now: Date.now() });
    try {
      const written = await mcpCall("memory_write", { path: "note/garage.md", content: "# Garage\n\nCar tyres, brakes.\n", reason: "Garage" });
      assert.equal(written.isError, false, written.text);
      assert.equal((await web("GET", "/api/semantic")).data.state, "filling");
      mock.timers.tick(QUIET_MS);
      await web("GET", "/api/semantic"); // reads the memory: its step runs after the response
      assert.equal((await web("GET", "/api/semantic")).data.state, "ready");
    } finally {
      mock.timers.reset();
    }

    const typing = await web("GET", "/api/search?q=automobile");
    assert.deepEqual([typing.data.mode, typing.data.hits.length], ["keyword", 0]);
    const paused = await web("GET", "/api/search?q=automobile&meaning=1");
    assert.equal(paused.data.mode, "hybrid");
    assert.deepEqual(paused.data.hits.map((h: { path: string; byMeaning: boolean }) => [h.path, h.byMeaning]), [["note/garage.md", true]]);
    assert.equal(paused.data.hits[0].title, "Garage");

    const tool = await mcpCall("memory_search", { query: "automobile" });
    assert.match(tool.text, /^1\. note\/garage\.md \(score [\d.]+, by meaning\)/);
  });

  it("stays on when the vectors can't be deleted, so that turning it off can be tried again", async () => {
    await web("POST", "/api/semantic/fill");
    kv.failing.add("delete semantic");
    const failed = await web("PUT", "/api/settings", { semanticSearch: false });
    assert.deepEqual([failed.status, failed.data.code], [503, "storageFailed"]);
    assert.equal((await web("GET", "/api/settings")).data.semanticSearch, true);
  });

  it("turned off, deletes the vectors and searches by keyword again", async () => {
    await web("POST", "/api/semantic/fill");
    assert.ok(kv.binary.has("semantic-index:v1"));
    const saved = await web("PUT", "/api/settings", { protectedPaths: ["context.md"], blockSensitive: true, semanticSearch: false });
    assert.equal(saved.data.semanticSearch, false);
    assert.equal(kv.binary.has("semantic-index:v1"), false);
    assert.equal((await web("GET", "/api/semantic")).data.state, "off");
    assert.equal((await web("GET", "/api/search?q=accordatore&meaning=1")).data.mode, "keyword");
    // An older page that doesn't know the setting leaves it as it is.
    const older = await web("PUT", "/api/settings", { protectedPaths: ["context.md"], blockSensitive: true });
    assert.equal(older.data.semanticSearch, false);
  });
});
