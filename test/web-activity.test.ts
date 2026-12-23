/** What changed and how to undo it, and what the home page shows: next steps, care, links, imports. */

import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { github, mcpCall, openMemory, web } from "./web-memory.ts";

beforeEach(openMemory);

describe("activity: what changed, undo and restore", () => {
  const path = "progetti/string-tuner.md";
  const read = async () => (await web("GET", `/api/file?path=${encodeURIComponent(path)}`)).data;

  it("lists every change, newest first, and shows one with its diff", async () => {
    github.externalEdit(path, "# String Tuner\n\nAccordatore per chitarra.\n", "Descrive meglio il progetto", "Claude");
    const { data } = await web("GET", "/api/activity");
    assert.equal(data.more, false);
    assert.equal(data.commits[0].subject, "Descrive meglio il progetto");
    const detail = (await web("GET", `/api/commit?sha=${data.commits[0].sha}`)).data;
    assert.deepEqual(
      detail.files.map((f: { path: string; status: string }) => [f.path, f.status]),
      [[path, "modified"]],
    );
    assert.match(detail.files[0].patch, /^-Accordatore\.$/m);
    assert.match(detail.files[0].patch, /^\+Accordatore per chitarra\.$/m);
    assert.equal((await web("GET", "/api/commit?sha=not-a-sha")).status, 400);
  });

  it("reads page and limit within their bounds", async () => {
    for (const path of ["/api/search?q=italiano&limit=-5", "/api/search?q=italiano&limit=x"]) assert.equal((await web("GET", path)).data.hits.length, 1, path);
    assert.equal((await web("GET", "/api/history?limit=2.5")).status, 200);
    assert.deepEqual((await web("GET", "/api/activity?page=60")).data, { commits: [], more: false }, "a page past the end is empty, not the last one again");
  });

  it("undoes a change, and refuses when the note changed afterwards", async () => {
    github.externalEdit(path, "# String Tuner\n\nAccordatore per chitarra.\n", "Descrive meglio il progetto", "Claude");
    const sha = github.head!;
    assert.equal((await web("POST", "/api/revert", { sha })).status, 200);
    assert.equal(github.text(path), "# String Tuner\n\nAccordatore.\n");
    assert.equal(github.commits[0]!.message.split("\n")[0], "Annulla: Descrive meglio il progetto");

    github.externalEdit(path, "# String Tuner\n\nUn'altra cosa.\n");
    assert.equal((await web("POST", "/api/revert", { sha })).status, 409, "the note changed since");
    assert.equal(github.text(path), "# String Tuner\n\nUn'altra cosa.\n");
  });

  it("undoes a new note by deleting it", async () => {
    github.externalEdit("appunti.md", "# Appunti\n", "Crea appunti.md", "ChatGPT");
    assert.equal((await web("POST", "/api/revert", { sha: github.head })).status, 200);
    assert.equal(github.text("appunti.md"), undefined);
  });

  it("undoes a change to several notes in one commit, or leaves them all as they are", async () => {
    const before = Object.fromEntries([path, "context.md"].map((note) => [note, github.text(note)!]));
    const sha = github.externalCommit({ [path]: "# Uno\n", "context.md": "# Due\n", "nuova.md": "# Tre\n" }, "Riordina tutto");
    github.failures.push({ call: "PATCH /git/refs", status: 502 });
    assert.equal((await web("POST", "/api/revert", { sha })).status, 500);
    assert.deepEqual([github.head, github.text(path), github.text("nuova.md")], [sha, "# Uno\n", "# Tre\n"], "nothing is half undone");

    const undone = await web("POST", "/api/revert", { sha });
    assert.deepEqual([undone.status, [...undone.data.paths].sort()], [200, ["context.md", "nuova.md", path]]);
    assert.deepEqual([github.commits[1]!.sha, github.text(path), github.text("context.md"), github.text("nuova.md")], [sha, before[path], before["context.md"], undefined]);
  });

  it("undoes a rename, and shows a change GitHub sends without its lines", async () => {
    const content = github.text(path);
    const sha = github.externalRename(path, "progetti/accordatore.md");
    assert.equal((await web("POST", "/api/revert", { sha })).status, 200);
    assert.deepEqual([github.text(path), github.text("progetti/accordatore.md")], [content, undefined]);

    github.withoutPatches = true;
    const { files } = (await web("GET", `/api/commit?sha=${sha}`)).data;
    assert.deepEqual(files.map((f: { status: string; patch: string | null }) => [f.status, f.patch]), [["renamed", null]]);
  });

  it("says that a change without notes can't be undone here, instead of claiming it was", async () => {
    const sha = github.externalCommit({ "logo.svg": "<svg/>" }, "Logo");
    const refused = await web("POST", "/api/revert", { sha });
    assert.deepEqual([refused.status, refused.data.code, github.head], [400, "cannotRevert", sha]);
  });

  it("names the connection that made a change, whatever its name holds", async () => {
    await mcpCall("memory_write", { path: "a.md", content: "# A\n", reason: "Prima" }, { label: "Claude · lavoro", clientName: "Claude Code" });
    // Saved before names lost their " · ": the app is after the last one.
    github.externalEdit("b.md", "# B\n", "Seconda\n\nvia: Claude · casa · Claude Code");
    const { commits } = (await web("GET", "/api/activity")).data;
    assert.deepEqual(
      commits.slice(0, 2).map((c: { label: string; client: string }) => [c.label, c.client]),
      [["Claude · casa", "Claude Code"], ["Claude - lavoro", "Claude Code"]],
    );
  });

  it("restores a note as it was right after an earlier change", async () => {
    github.externalEdit(path, "# String Tuner\n\nVersione due.\n");
    const second = github.head!;
    github.externalEdit(path, "# String Tuner\n\nVersione tre.\n");
    const file = await read();
    assert.equal((await web("POST", "/api/restore", { path, sha: second, version: file.version })).status, 200);
    assert.equal(github.text(path), "# String Tuner\n\nVersione due.\n");
    assert.equal(github.commits[0]!.message.split("\n")[0], `Ripristina ${path} (${second.slice(0, 7)})`);
    assert.equal((await web("POST", "/api/restore", { path, sha: second, version: file.version })).status, 409, "a stale version is refused");
  });
});

describe("today, health, links and imports", () => {
  it("lists the projects with their open next steps, what needs care, and the notes that link to one", async () => {
    github.externalEdit(
      "progetti/string-tuner.md",
      "# String Tuner\n\nAccordatore.\n\n## Stato\n\nIn test.\n\n## Prossimi passi\n\n- [x] Fatto\n- [ ] Calibrare il **microfono**\n- [ ] Pubblicare la beta\n",
    );
    github.externalEdit("progetti/vecchio.md", "# Vecchio\n\n## Stato\n\nFermo.\n");
    github.externalEdit("lezioni.md", "# Lezioni\n\n### 2026-12-01 · Claude\n\nUna lezione.\n\n### Gradle lento · 2026-12-02 · Claude\n\nAltra.\n");
    github.externalEdit("appunti.md", "# Appunti\n\nVedi [il progetto](progetti/string-tuner.md) e [questa](progetti/manca.md).\n");
    github.externalEdit("archivio/finito.md", "# Finito\n\n## Stato\n\nChiuso.\n");

    const { data } = await web("GET", "/api/today");
    const tuner = data.projects.find((p: { path: string }) => p.path === "progetti/string-tuner.md");
    assert.deepEqual([tuner.status, tuner.open, tuner.next.map((n: { text: string }) => n.text)], ["In test.", 2, ["Calibrare il microfono", "Pubblicare la beta"]]);
    assert.equal(tuner.next[0].line, 11);
    assert.ok(!data.projects.some((p: { path: string }) => p.path.startsWith("archivio/")));
    assert.ok(data.contextBytes > 500);
    const kinds = data.issues.map((i: { kind: string; path?: string }) => `${i.kind}:${i.path ?? ""}`);
    assert.ok(kinds.includes("noSummary:progetti/vecchio.md"), kinds.join(" "));
    assert.ok(kinds.includes("untitled:lezioni.md"));
    assert.deepEqual(
      data.issues.find((i: { kind: string }) => i.kind === "brokenLink"),
      { kind: "brokenLink", path: "appunti.md", target: "progetti/manca.md" },
    );
    assert.deepEqual((await web("GET", "/api/links?path=progetti/string-tuner.md")).data.backlinks, [{ path: "appunti.md", title: "Appunti" }]);
  });

  it("imports memories from another assistant as proposals, without what context.md says or what looks secret", async () => {
    const result = await web("POST", "/api/import", {
      source: "ChatGPT",
      text: "Ecco le tue memorie:\n- Rispondi in italiano.\n- Lavora con Vue 3 e TypeScript\n- La mia chiave: sk-ant-abcdefghijklmnopqrstuvwxyz123456\n* Lavora con Vue 3 e TypeScript\n# Altro\n\n1. Preferisce risposte brevi",
    });
    assert.deepEqual(result.data, { added: 3, duplicates: 1, sensitive: 1, skipped: 0 });
    const pending = (await web("GET", "/api/proposals")).data.pending.filter((p: { author: string }) => p.author === "Import (ChatGPT)");
    assert.deepEqual(
      pending.map((p: { rule: string; target: string }) => [p.rule, p.target]),
      [
        ["Ecco le tue memorie:", "context.md"],
        ["Lavora con Vue 3 e TypeScript", "context.md"],
        ["Preferisce risposte brevi", "context.md"],
      ],
    );
    assert.equal((await web("POST", "/api/import", { source: "ChatGPT", text: "\n- ok\n" })).status, 400);
  });

  it("leaves archived notes out of the index assistants load", async () => {
    github.externalEdit("archivio/finito.md", "# Finito\n\nChiuso nel 2025.\n");
    const { text } = await mcpCall("memory_context", {});
    assert.doesNotMatch(text, /- archivio\/finito\.md/);
    assert.match(text, /Archived: 1 more notes in archivio\//);
  });
});
