/** Rule proposals: how they are read, and what approving or discarding one writes. */

import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { MAX_FILE_BYTES } from "../src/guard.ts";
import { formatRule, parseProposals } from "../src/proposals.ts";
import { findItem, groupsOf, insertLine, insertRule, removeItem, sectionsOf, similarRule } from "../src/sections.ts";
import { rulesOf } from "./helpers.ts";
import { github, openMemory, PROPOSALS, web } from "./web-memory.ts";

beforeEach(openMemory);

describe("rule proposals", () => {
  it("reads proposals in the documented format and in free form", async () => {
    const [first, second] = await parseProposals(PROPOSALS);
    assert.deepEqual(
      { date: first!.date, author: first!.author, rule: first!.rule, target: first!.target, when: first!.when, why: first!.why },
      {
        date: "2026-12-02",
        author: "ChatGPT",
        rule: "Quando scrivi codice per i miei progetti, usa TypeScript invece di JavaScript",
        target: "context.md",
        when: "ogni volta che scrivi codice",
        why: "i progetti attivi sono in TypeScript",
      },
    );
    assert.equal(second!.rule, "Rispondi in modo conciso: prima la risposta, poi i dettagli.");
    assert.equal(second!.author, "Claude lavoro");
    assert.notEqual(first!.id, second!.id);
  });

  it("approves a rule into the rules section of context.md and removes the proposal", async () => {
    const { data } = await web("GET", "/api/proposals");
    assert.equal(data.pending.length, 2);
    assert.deepEqual(data.globalGroups, [{ path: "Regole globali", rules: true, items: [{ n: 1, text: "Rispondi in italiano." }] }]);
    const proposal = data.pending[0];
    assert.equal(proposal.target, "context.md");
    assert.equal(
      proposal.line,
      "Quando scrivi codice per i miei progetti, usa TypeScript invece di JavaScript. Quando: ogni volta che scrivi codice. Perché: i progetti attivi sono in TypeScript.",
    );

    const approved = await web("POST", "/api/proposals/approve", { id: proposal.id, rule: "Scrivi il codice in TypeScript." });
    assert.equal(approved.status, 200, JSON.stringify(approved.data));
    assert.equal(
      github.text("context.md"),
      "# Chi sono\n\n## Regole globali\n\nValgono ovunque.\n\n- Rispondi in italiano.\n- Scrivi il codice in TypeScript.\n\n## Progetti attivi\n\n- String Tuner\n",
    );
    assert.doesNotMatch(github.text("proposte.md")!, /ChatGPT/);
    assert.match(github.text("proposte.md")!, /^# Proposte di regole\n\nFormato di ogni proposta: …\n\n### 2026-12-03 · Claude lavoro\n/);
    // The rule and the proposal change together, in one commit that says both.
    const [commit, before] = github.commits;
    assert.match(commit!.message, /^Proposta approvata: Scrivi il codice in TypeScript\.\n\nvia: me · web\nNuova regola: Scrivi il codice in TypeScript\.$/);
    assert.deepEqual([[...commit!.changed].sort(), before!.message], [["context.md", "proposte.md"], "Initial memory"]);

    const again = await web("POST", "/api/proposals/approve", { id: proposal.id });
    assert.equal(again.status, 409);
  });

  it("approves whole or not at all: after a failure the rule is not there, and trying again writes it once", async () => {
    const { data } = await web("GET", "/api/proposals");
    const body = { id: data.pending[0].id, rule: "Scrivi il codice in TypeScript." };
    const before = [github.text("context.md"), github.text("proposte.md")];
    github.failures.push({ call: "PATCH /git/refs", status: 502 });
    assert.equal((await web("POST", "/api/proposals/approve", body)).status, 500);
    assert.deepEqual([github.text("context.md"), github.text("proposte.md")], before);

    assert.equal((await web("POST", "/api/proposals/approve", body)).status, 200);
    assert.equal(github.text("context.md")!.split("Scrivi il codice in TypeScript.").length, 2, "the rule is there once");
    assert.equal((await web("GET", "/api/proposals")).data.pending.length, 1);
  });

  it("discards a proposal and keeps count of decisions in the history", async () => {
    const { data } = await web("GET", "/api/proposals");
    assert.equal((await web("POST", "/api/proposals/discard", { id: data.pending[1].id, reason: "Lo dice già context.md" })).status, 200);
    const after = await web("GET", "/api/proposals");
    assert.equal(after.data.pending.length, 1);
    assert.deepEqual(
      after.data.decided.map((d: { decision: string; rule: string; reason: string | null }) => [d.decision, d.rule, d.reason]),
      [["discarded", "Rispondi in modo conciso: prima la risposta, poi i dettagli.", "Lo dice già context.md"]],
    );
  });

  it("keeps a proposal appended meanwhile by an assistant", async () => {
    const { data } = await web("GET", "/api/proposals");
    const originalFetch = github.fetch;
    let injected = false;
    github.fetch = async (input, init) => {
      if (!injected && init?.method === "PUT" && String(input).endsWith("/proposte.md")) {
        injected = true;
        github.externalEdit("proposte.md", `${github.text("proposte.md")}\n### 2026-12-03 · Gemini CLI\n\nUsa date ISO.\n`);
      }
      return originalFetch(input, init);
    };
    assert.equal((await web("POST", "/api/proposals/discard", { id: data.pending[0].id })).status, 200);
    const text = github.text("proposte.md")!;
    assert.doesNotMatch(text, /ChatGPT/);
    assert.match(text, /Gemini CLI/);
    assert.match(text, /Claude lavoro/);
  });

  it("formats and inserts rules, creating the section when missing", () => {
    assert.equal(formatRule({ rule: "Usa pnpm", when: "installazione", why: "il lockfile è pnpm" }), "Usa pnpm. Quando: installazione. Perché: il lockfile è pnpm.");
    assert.equal(insertRule("# Plant Care\n\nApp.\n", "progetti/plant-care.md", "Usa Expo."), "# Plant Care\n\nApp.\n\n## Regole del progetto\n\n- Usa Expo.\n");
    assert.equal(
      insertRule("# P\n\n## Regole del progetto\n\nNessuna per ora.\n\n## Stato\n\nOk.\n", "progetti/p.md", "Usa Expo."),
      "# P\n\n## Regole del progetto\n\nNessuna per ora.\n\n- Usa Expo.\n\n## Stato\n\nOk.\n",
    );
    assert.deepEqual(rulesOf("## Regole globali\n\n- Uno.\n- …  Quando: …\n* Due.\n"), ["Uno.", "Due."]);
  });
});

describe("proposals that change, remove or place a line", () => {
  const GROUPED =
    "# Chi sono\n\n## Regole globali\n\nValgono ovunque.\n\n### Risposte\n\n- Rispondi in italiano.\n- Sii conciso.\n\n### Codice\n\n" +
    "- Prima di proporre codice, leggi le regole del progetto. Perché: ogni progetto ha le sue.\n\n## Progetti attivi\n\n- String Tuner\n";

  it("reads changes, removals and the section a rule goes in", async () => {
    const [change, remove, add] = await parseProposals(
      "# Proposte di regole\n\n### 2026-12-04 · ChatGPT\n\n- Regola: Rispondi in italiano; codice e commit in inglese\n- Sostituisce: Rispondi in italiano.\n- Dove: `context.md`\n\n" +
        '### 2026-12-04 · Claude\n\n- Togli: "Non salvare dati sensibili nella memoria."\n- Perché: lo blocca già il server\n\n' +
        "### 2026-12-04 · Codex\n\n- Rule: Read the tests before changing code\n- Section: Code\n",
    );
    assert.deepEqual([change!.kind, change!.replaces, change!.rule], ["change", "Rispondi in italiano.", "Rispondi in italiano; codice e commit in inglese"]);
    assert.deepEqual([remove!.kind, remove!.rule, remove!.why], ["remove", "Non salvare dati sensibili nella memoria.", "lo blocca già il server"]);
    assert.deepEqual([add!.kind, add!.group, add!.replaces], ["add", "Code", null]);
  });

  it("numbers the rules across their groups and finds a line by its words", () => {
    assert.deepEqual(
      sectionsOf(GROUPED).map((s) => [s.path, s.rules, s.items.map((i) => i.n)]),
      [
        ["Chi sono", false, []],
        ["Regole globali", true, []],
        ["Regole globali › Risposte", true, [1, 2]],
        ["Regole globali › Codice", true, [3]],
        ["Progetti attivi", false, [null]],
      ],
    );
    assert.equal(findItem(GROUPED, "rispondi in italiano")?.n, 1);
    assert.equal(findItem(GROUPED, "Prima di proporre codice, leggi le regole del progetto")?.n, 3);
    assert.equal(findItem(GROUPED, "Usa le tab"), null);
    assert.equal(similarRule(GROUPED, "Prima di scrivere codice, leggi le regole del progetto e i test")?.n, 3);
    assert.equal(similarRule(GROUPED, "Usa le tab"), null);
    assert.equal(insertLine(GROUPED, "context.md", "Niente emoji.", "Risposte"), GROUPED.replace("- Sii conciso.\n", "- Sii conciso.\n- Niente emoji.\n"));
    assert.equal(removeItem(GROUPED, findItem(GROUPED, "Sii conciso")!), GROUPED.replace("- Sii conciso.\n", ""));
    assert.equal(
      insertLine("# P\n\n## Regole globali\n\n### Vuoto\n\n## Altro\n", "context.md", "Uno.", "Vuoto"),
      "# P\n\n## Regole globali\n\n### Vuoto\n\n- Uno.\n\n## Altro\n",
    );
  });

  it("changes, removes and files rules in the group the owner picks", async () => {
    github.externalEdit("context.md", GROUPED);
    github.externalEdit(
      "proposte.md",
      "# Proposte di regole\n\n### 2026-12-04 · ChatGPT\n\n- Regola: Rispondi in italiano; codice e commit in inglese\n- Sostituisce: Rispondi in italiano\n\n" +
        "### 2026-12-04 · Claude\n\n- Togli: Sii conciso\n\n### 2026-12-04 · Codex\n\n- Regola: Niente emoji\n- Sezione: Codice\n",
    );
    const { data } = await web("GET", "/api/proposals");
    const [change, remove, add] = data.pending;
    assert.deepEqual(change.match, { path: "Regole globali › Risposte", n: 1, text: "Rispondi in italiano.", under: 0 });
    assert.equal(remove.kind, "remove");
    assert.equal(add.group, "Regole globali › Codice");
    assert.deepEqual(
      data.globalGroups.map((g: { path: string }) => g.path),
      ["Regole globali", "Regole globali › Risposte", "Regole globali › Codice"],
    );

    assert.equal((await web("POST", "/api/proposals/approve", { id: add.id, group: "Regole globali › Risposte" })).status, 200);
    assert.equal((await web("POST", "/api/proposals/approve", { id: change.id, replaces: change.match.text })).status, 200);
    assert.equal((await web("POST", "/api/proposals/approve", { id: remove.id })).status, 200);
    assert.equal(
      github.text("context.md"),
      GROUPED.replace("- Rispondi in italiano.\n- Sii conciso.\n", "- Rispondi in italiano; codice e commit in inglese.\n- Niente emoji.\n"),
    );
    assert.deepEqual(
      github.commits.slice(0, 3).map((c) => c.message.split("\n").filter((_, line) => line === 0 || line === 3)),
      [
        ["Proposta approvata: Sii conciso", "Regola tolta: Sii conciso."],
        ["Proposta approvata: Rispondi in italiano; codice e commit in inglese.", "Regola cambiata: Rispondi in italiano; codice e commit in inglese."],
        ["Proposta approvata: Niente emoji.", "Nuova regola: Niente emoji."],
      ],
    );
  });

  it("files a line copied with its list marker or as a table row without garbling it, and adds When/Why only to rules", async () => {
    github.externalEdit("context.md", GROUPED);
    github.externalEdit(
      "proposte.md",
      "# Proposte di regole\n\n### 2026-12-09 · Claude\n\n- Regola: - [Plant Care](progetti/plant-care.md): app per le piante.\n- Sezione: Progetti attivi\n" +
        "- Quando: ogni conversazione\n- Perché: manca dall'elenco\n\n### 2026-12-09 · Codex\n\n- Regola: | Niente emoji | mai |\n- Sezione: Risposte\n- Perché: distraggono\n\n" +
        "### 2026-12-09 · ChatGPT\n\n- Regola: - Sii breve\n- Sostituisce: - Sii conciso.\n- Quando: sempre\n",
    );
    const { data } = await web("GET", "/api/proposals");
    const [project, table, change] = data.pending;
    assert.deepEqual([project.rule, project.line], ["[Plant Care](progetti/plant-care.md): app per le piante.", "[Plant Care](progetti/plant-care.md): app per le piante."]);
    assert.deepEqual([table.rule, table.line], ["Niente emoji · mai", "Niente emoji · mai. Perché: distraggono."]);
    assert.deepEqual([change.replaces, change.line, change.match?.n], ["Sii conciso.", "Sii breve. Quando: sempre.", 2]);

    for (const p of [project, table]) assert.equal((await web("POST", "/api/proposals/approve", { id: p.id })).status, 200);
    assert.equal((await web("POST", "/api/proposals/approve", { id: change.id, replaces: change.match.text })).status, 200);
    assert.equal(
      github.text("context.md"),
      GROUPED.replace("- Sii conciso.\n", "- Sii breve. Quando: sempre.\n- Niente emoji · mai. Perché: distraggono.\n").replace(
        "- String Tuner\n",
        "- String Tuner\n- [Plant Care](progetti/plant-care.md): app per le piante.\n",
      ),
    );
    assert.equal(formatRule({ rule: "- Usa pnpm", when: "sempre", why: null }, "it", false), "Usa pnpm");
    assert.equal(insertLine(GROUPED, "context.md", "- Niente emoji.", "Risposte"), GROUPED.replace("- Sii conciso.\n", "- Sii conciso.\n- Niente emoji.\n"));
  });

  it("changes, removes and adds the rows of a table, and prefers the line in the section the proposal names", async () => {
    const MAP = "\n## Mappa della memoria\n\n| Cosa | Dove |\n|---|---|\n| Lezioni tecniche | `lezioni.md`, con memory_append |\n| Regole | `context.md` |\n";
    const content = GROUPED.replace("- Sii conciso.\n", "- Sii conciso.\n- Le lezioni tecniche vanno in lezioni.md con memory_append.\n") + MAP;
    const query = "Lezioni tecniche vanno in lezioni.md con memory_append";
    assert.equal(findItem(content, query)?.n, 3);
    assert.deepEqual(findItem(content, query, "Mappa della memoria"), {
      start: 24,
      end: 25,
      textEnd: 25,
      text: "Lezioni tecniche · `lezioni.md`, con memory_append",
      n: null,
      path: "Mappa della memoria",
    });
    assert.equal(findItem(content, "Rispondi in italiano", "Mappa della memoria")?.n, 1);
    // The section a proposal names is offered, and so pre-selected, even while it is empty.
    assert.equal(groupsOf(GROUPED).some((g) => g.path === "Chi sono"), false);
    assert.deepEqual(groupsOf(GROUPED, "Chi sono")[0], { path: "Chi sono", rules: false, items: [] });

    github.externalEdit("context.md", content);
    github.externalEdit(
      "proposte.md",
      "# Proposte di regole\n\n### 2026-12-09 · Claude\n\n- Regola: | Lezioni tecniche | `lezioni.md`; il web in `lezioni-web.md` |\n" +
        "- Sostituisce: | Lezioni tecniche | `lezioni.md`, con memory_append |\n- Sezione: Mappa della memoria\n- Quando: aggiungendo una lezione\n\n" +
        "### 2026-12-09 · Codex\n\n- Regola: | Proposte | `proposte.md` |\n- Sezione: Mappa della memoria\n- Perché: manca\n\n" +
        "### 2026-12-09 · ChatGPT\n\n- Togli: | Regole | `context.md` |\n",
    );
    const { data } = await web("GET", "/api/proposals");
    const [change, add, remove] = data.pending;
    assert.deepEqual(change.match, { path: "Mappa della memoria", n: null, text: "Lezioni tecniche · `lezioni.md`, con memory_append", under: 0 });
    assert.equal(change.line, "Lezioni tecniche · `lezioni.md`; il web in `lezioni-web.md`");
    assert.deepEqual(change.lines, {
      rules: "Lezioni tecniche · `lezioni.md`; il web in `lezioni-web.md`. Quando: aggiungendo una lezione.",
      other: "Lezioni tecniche · `lezioni.md`; il web in `lezioni-web.md`",
    });
    assert.deepEqual([add.group, add.line], ["Mappa della memoria", "Proposte · `proposte.md`"]);
    assert.deepEqual(remove.match?.text, "Regole · `context.md`");
    assert.deepEqual(data.pending[0].groups.find((g: { path: string }) => g.path === "Mappa della memoria"), {
      path: "Mappa della memoria",
      rules: false,
      items: [
        { n: null, text: "Lezioni tecniche · `lezioni.md`, con memory_append" },
        { n: null, text: "Regole · `context.md`" },
      ],
    });

    assert.equal((await web("POST", "/api/proposals/approve", { id: change.id, replaces: change.match.text })).status, 200);
    assert.equal((await web("POST", "/api/proposals/approve", { id: add.id })).status, 200);
    assert.equal((await web("POST", "/api/proposals/approve", { id: remove.id })).status, 200);
    assert.equal(
      github.text("context.md"),
      content.replace(MAP, "\n## Mappa della memoria\n\n| Cosa | Dove |\n|---|---|\n| Lezioni tecniche | `lezioni.md`; il web in `lezioni-web.md` |\n| Proposte | `proposte.md` |\n"),
    );
  });

  it("changes the line the owner saw when another section has the same one", async () => {
    github.externalEdit("progetti/stack.md", "# Stack\n\n## Frontend\n\n- Vitest\n\n## Backend\n\n- Vitest\n", "Add stack");
    github.externalEdit("proposte.md", "# Proposte\n\n### 2026-12-23 · Claude\n\n- Togli: Vitest\n- Dove: progetti/stack.md\n- Sezione: Backend\n", "Propone");
    const [shown] = (await web("GET", "/api/proposals")).data.pending;
    assert.deepEqual(shown.match, { path: "Backend", n: null, text: "Vitest", under: 0 });
    // Also from a page left open since an earlier version, which doesn't say the section.
    for (const section of [{ section: shown.match.path }, {}]) {
      const approved = await web("POST", "/api/proposals/approve", { id: shown.id, target: shown.target, kind: "remove", replaces: shown.match.text, ...section });
      assert.equal(approved.status, 200);
      assert.equal(github.text("progetti/stack.md"), "# Stack\n\n## Frontend\n\n- Vitest\n\n## Backend\n");
      github.externalEdit("progetti/stack.md", "# Stack\n\n## Frontend\n\n- Vitest\n\n## Backend\n\n- Vitest\n", "Again");
      github.externalEdit("proposte.md", "# Proposte\n\n### 2026-12-23 · Claude\n\n- Togli: Vitest\n- Dove: progetti/stack.md\n- Sezione: Backend\n", "Propone");
    }
  });

  it("asks to look again when several lines are the one to change and nothing tells which", async () => {
    github.externalEdit("progetti/stack.md", "# Stack\n\n## Frontend\n\n- Vitest\n\n## Backend\n\n- Vitest\n", "Add stack");
    github.externalEdit("proposte.md", "# Proposte\n\n### 2026-12-23 · Claude\n\n- Togli: Jest\n- Dove: progetti/stack.md\n", "Propone");
    const [shown] = (await web("GET", "/api/proposals")).data.pending;
    const refused = await web("POST", "/api/proposals/approve", { id: shown.id, target: shown.target, kind: "remove", replaces: "Vitest" });
    assert.deepEqual([refused.status, refused.data.code], [409, "ruleGone"]);
  });

  it("says how many lines go away with the one to remove", async () => {
    github.externalEdit("context.md", "# Io\n\n## Regole globali\n\n- Usa questi strumenti:\n  - pnpm\n\n  - vitest\n- Sii breve.\n");
    github.externalEdit("proposte.md", "# Proposte\n\n### 2026-12-23 · Claude\n\n- Togli: Usa questi strumenti:\n", "Propone");
    const [shown] = (await web("GET", "/api/proposals")).data.pending;
    assert.deepEqual(shown.match, { path: "Regole globali", n: 1, text: "Usa questi strumenti:", under: 2 });
  });

  it("never writes over a note too large to be read here", async () => {
    const large = `# Io\n\n${"x".repeat(MAX_FILE_BYTES)}\n`;
    github.externalEdit("context.md", large);
    const [shown] = (await web("GET", "/api/proposals")).data.pending;
    const refused = await web("POST", "/api/proposals/approve", { id: shown.id }, { "X-OAM-Lang": "en" });
    assert.deepEqual([refused.status, refused.data.code], [409, "noteUnread"]);
    assert.match(refused.data.error, /context\.md/);
    assert.equal(github.text("context.md"), large);
  });

  it("refuses to change a line that is gone, and can add it as a new rule instead", async () => {
    github.externalEdit("proposte.md", "# Proposte di regole\n\n### 2026-12-04 · ChatGPT\n\n- Regola: Usa gli spazi\n- Sostituisce: Usa le tab\n");
    const { data } = await web("GET", "/api/proposals");
    assert.equal(data.pending[0].match, null);
    assert.equal((await web("POST", "/api/proposals/approve", { id: data.pending[0].id })).status, 409);
    assert.equal((await web("POST", "/api/proposals/approve", { id: data.pending[0].id, kind: "add" })).status, 200);
    assert.match(github.text("context.md")!, /- Rispondi in italiano\.\n- Usa gli spazi\.\n/);
  });
});
