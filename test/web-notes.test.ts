/** Notes from the web interface: read, save, move and delete them, and change them line by line. */

import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { github, mcpCall, openMemory, readFile, web } from "./web-memory.ts";

beforeEach(openMemory);

describe("notes", () => {
  it("lists the memory with titles, last change and protection", async () => {
    github.now = "2026-12-03T08:00:00Z";
    github.externalEdit("progetti/string-tuner.md", "# String Tuner\n\nAggiornato.\n", "Aggiorna lo stato", "Claude lavoro");
    const { data } = await web("GET", "/api/memory");
    const tuner = data.files.find((f: { path: string }) => f.path === "progetti/string-tuner.md");
    assert.deepEqual(
      { title: tuner.title, updated: tuner.updated, updatedBy: tuner.updatedBy, protected: tuner.protected },
      { title: "String Tuner", updated: "2026-12-03T08:00:00Z", updatedBy: "Claude lavoro", protected: false },
    );
    assert.equal(data.files.find((f: { path: string }) => f.path === "context.md").protected, true);
    assert.equal(data.proposals, 2);
    // Cached by commit: a second listing asks GitHub for the dates no more.
    await web("GET", "/api/memory");
    assert.equal(github.count("POST /graphql"), 1);
  });

  it("lets the owner change a protected file, with the version", async () => {
    const { content, version } = await readFile("context.md");
    const saved = await web("PUT", "/api/file", { path: "context.md", content: `${content}\nAggiunta.\n`, version, reason: "Aggiunta" });
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    assert.match(github.text("context.md")!, /Aggiunta\.\n$/);
    assert.match(github.commits[0]!.message, /^Aggiunta\n\nvia: me · web$/);
    assert.equal(github.commits[0]!.author.name, "me");

    const stale = await web("PUT", "/api/file", { path: "context.md", content: "vecchio", version, reason: "x" });
    assert.equal(stale.status, 409);
    assert.equal(stale.data.conflict, true);
    const duplicate = await web("PUT", "/api/file", { path: "progetti/string-tuner.md", content: "x" });
    assert.equal(duplicate.status, 409);
  });

  it("warns about sensitive data, and saves it only when the owner insists", async () => {
    const body = { path: "note.md", content: "IBAN IT60X0542811101000000123456", reason: "Conto" };
    const refused = await web("PUT", "/api/file", body);
    assert.equal(refused.status, 422);
    assert.equal(refused.data.sensitive, "an IBAN");
    assert.equal(github.files.has("note.md"), false);
    const forced = await web("PUT", "/api/file", { ...body, allowSensitive: true });
    assert.equal(forced.status, 200);
    assert.match(github.commits[0]!.message, /Sensitive-data check overridden by the owner: an IBAN$/);
  });

  it("searches, shows history and deletes", async () => {
    const hits = await web("GET", "/api/search?q=accordatore");
    assert.equal(hits.data.hits[0].path, "progetti/string-tuner.md");
    assert.equal(hits.data.hits[0].title, "String Tuner");
    assert.deepEqual((await web("GET", "/api/search?q=a")).data.hits, []);

    const { version } = await readFile("progetti/string-tuner.md");
    assert.equal((await web("DELETE", `/api/file?path=progetti/string-tuner.md&version=${version}`)).status, 200);
    assert.equal(github.files.has("progetti/string-tuner.md"), false);
    const history = await web("GET", "/api/history?limit=5");
    assert.deepEqual(
      { subject: history.data.commits[0].subject, label: history.data.commits[0].label, client: history.data.commits[0].client },
      { subject: "Elimina progetti/string-tuner.md", label: "me", client: "web" },
    );
  });
});

describe("editing a note line by line, and moving it", () => {
  const read = async (path: string) => (await web("GET", `/api/file?path=${encodeURIComponent(path)}`)).data;

  it("changes, adds and deletes a rule from its card, and ticks a next step", async () => {
    const path = "progetti/string-tuner.md";
    github.externalEdit(path, "# String Tuner\n\n## Regole del progetto\n\n- Usa pnpm. Quando: build.\n\n## Prossimi passi\n\n- [ ] Calibrare il microfono\n");
    let file = await read(path);
    const change = { path, version: file.version, op: "change", line: 4, rule: "Usa pnpm, non npm", when: "installazione e build", why: "il lockfile è pnpm" };
    const changed = await web("POST", "/api/line", change);
    assert.equal(changed.status, 200);
    assert.equal((await web("POST", "/api/line", change)).status, 409, "a stale version is refused");
    file = await read(path);
    assert.deepEqual([changed.data.content, changed.data.version], [file.content, file.version], "the answer has the note as it is now");
    assert.equal((await web("POST", "/api/line", { path, version: file.version, op: "add", group: "Regole del progetto", rule: "Niente Yarn" })).status, 200);
    file = await read(path);
    assert.equal((await web("POST", "/api/line", { path, version: file.version, op: "tick", line: 9, done: true })).status, 200);
    assert.equal(
      github.text(path),
      "# String Tuner\n\n## Regole del progetto\n\n- Usa pnpm, non npm. Quando: installazione e build. Perché: il lockfile è pnpm.\n- Niente Yarn.\n\n## Prossimi passi\n\n- [x] Calibrare il microfono\n",
    );
    file = await read(path);
    const again = await web("POST", "/api/line", { path, version: file.version, op: "tick", line: 9, done: true });
    assert.deepEqual([again.status, again.data], [200, { path, version: file.version, unchanged: true, content: file.content }], "ticked already: no commit");
    assert.equal((await web("POST", "/api/line", { path, version: file.version, op: "remove", line: 5 })).status, 200);
    assert.doesNotMatch(github.text(path)!, /Yarn/);
    assert.deepEqual(
      github.commits.slice(0, 4).map((c) => c.message.split("\n")[0]),
      ["Regola tolta: Niente Yarn.", "Fatto: Calibrare il microfono", "Nuova regola: Niente Yarn.", "Regola cambiata: Usa pnpm, non npm. Quando: installazione e build. Perché: il lockfile è pnpm."],
    );
  });

  it("moves a note, and refuses to move context.md", async () => {
    const file = await read("progetti/string-tuner.md");
    assert.equal((await web("POST", "/api/move", { from: file.path, to: "archivio/string-tuner.md", version: file.version })).status, 200);
    assert.equal(github.text("progetti/string-tuner.md"), undefined);
    assert.equal(github.text("archivio/string-tuner.md"), "# String Tuner\n\nAccordatore.\n");
    const context = await read("context.md");
    assert.equal((await web("POST", "/api/move", { from: "context.md", to: "chi-sono.md", version: context.version })).status, 400);
  });
});

describe("a write that fails on GitHub", () => {
  it("leaves one copy of a moved note, and moving it again works", async () => {
    const from = "progetti/string-tuner.md";
    const to = "archivio/string-tuner.md";
    const { version, content } = await readFile(from);
    for (const call of ["POST /git/trees", "POST /git/commits", "PATCH /git/refs"]) {
      github.failures.push({ call, status: 502 });
      assert.equal((await web("POST", "/api/move", { from, to, version })).status, 500, call);
      assert.deepEqual([github.text(from), github.text(to)], [content, undefined], call);
    }
    const commits = github.commits.length;
    assert.equal((await web("POST", "/api/move", { from, to, version })).status, 200);
    assert.deepEqual([github.text(from), github.text(to), github.commits.length], [undefined, content, commits + 1]);
  });

  it("is explained in the owner's language, once and with the same answer everywhere", async () => {
    const italian = { "X-OAM-Lang": "it" };
    const big = await web("PUT", "/api/file", { path: "a.md", content: "x".repeat(200_001) }, italian);
    assert.deepEqual([big.status, big.data.code], [400, "tooBig"]);
    assert.match(big.data.error, /^La nota sarebbe di /);
    github.failures.push({ call: "PUT /contents/a.md", status: 403 });
    const refused = await web("PUT", "/api/file", { path: "a.md", content: "# A\n" }, italian);
    assert.deepEqual([refused.status, refused.data.code], [503, "githubTokenRefused"]);
    assert.match(refused.data.error, /GITHUB_TOKEN/);
  });
});

describe("a rule is one line of at most 600 characters", () => {
  const long = `Usa sempre ${"parole molto precise ".repeat(30).trim()}`;

  it("refuses a longer rule from its card and from a proposal, instead of cutting it", async () => {
    const path = "progetti/string-tuner.md";
    github.externalEdit(path, "# String Tuner\n\n## Regole del progetto\n\n- Usa pnpm.\n");
    const file = await readFile(path);
    const added = await web("POST", "/api/line", { path, version: file.version, op: "add", group: "Regole del progetto", rule: long, why: "serve" }, { "X-OAM-Lang": "en" });
    assert.equal(added.status, 400);
    assert.match(added.data.error, /^The rule, with When and Why, is 6\d\d characters long: the limit is 600\. Shorten it, or split it into several rules\.$/);
    assert.equal(github.text(path), "# String Tuner\n\n## Regole del progetto\n\n- Usa pnpm.\n");

    github.externalEdit("proposte.md", `# Proposte di regole\n\n### 2026-12-16 · Claude\n\n- Regola: ${long}\n- Dove: \`context.md\`\n- Perché: serve\n`);
    const [proposal] = (await web("GET", "/api/proposals")).data.pending;
    const refused = await web("POST", "/api/proposals/approve", { id: proposal.id }, { "X-OAM-Lang": "it" });
    assert.equal(refused.status, 400);
    assert.match(refused.data.error, /^La regola, con Quando e Perché, è di 6\d\d caratteri: il massimo è 600\./);
    assert.doesNotMatch(github.text("context.md")!, /parole molto precise/);
    assert.match(github.text("proposte.md")!, /parole molto precise/, "the proposal waits, to be shortened or discarded");

    // Shortened in the preview, it goes in whole.
    const approved = await web("POST", "/api/proposals/approve", { id: proposal.id, rule: "Usa parole precise. Perché: serve." });
    assert.equal(approved.status, 200, JSON.stringify(approved.data));
    assert.match(github.text("context.md")!, /\n- Usa parole precise\. Perché: serve\.\n/);
  });

  it("tells assistants the limit, and refuses a proposal that doesn't fit while they can still split it", async () => {
    assert.match((await mcpCall("memory_context", {})).text, /A rule is one line of at most 600 characters, When and Why included: split a longer one/);
    const refused = await mcpCall("memory_append", { path: "proposte.md", text: `- Regola: ${long}\n- Dove: \`context.md\``, reason: "Proposta" });
    assert.equal(refused.isError, true);
    assert.match(refused.text, /would be 6\d\d characters with its When and Why; a rule is one line of at most 600\. Shorten it, or split it/);
    assert.doesNotMatch(github.text("proposte.md")!, /parole molto precise/);
    const fits = await mcpCall("memory_append", { path: "proposte.md", text: "- Regola: Usa parole precise\n- Dove: `context.md`", reason: "Proposta" });
    assert.equal(fits.isError, false, fits.text);
  });
});
