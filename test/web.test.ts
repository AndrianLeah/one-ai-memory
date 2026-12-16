/**
 * The web interface's API, end to end against an in-memory GitHub, KV and
 * OAuth grant store: sessions, same-origin writes, notes, proposals,
 * connections and settings (which also change what assistants may do).
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { AuthProps } from "../src/env.ts";
import { handleMcp, handleTokenMcp } from "../src/mcp.ts";
import { hashToken, MAX_TOKENS } from "../src/tokens.ts";
import { findItem, formatRule, groupsOf, insertLine, insertRule, parseProposals, removeItem, rulesOf, sectionsOf, similarRule } from "../src/proposals.ts";
import { engineOf, QUIET_MS, type SemanticDeps } from "../src/semantic.ts";
import { createSession, handleWeb, isWebRoute, type WebEnv } from "../src/web.ts";
import { FakeGitHub, FakeKV, fakeEmbedder } from "./helpers.ts";

const BASE = "https://memory.test";

interface FakeGrant {
  id: string;
  clientId: string;
  userId: string;
  scope: string[];
  metadata: Record<string, string>;
  createdAt: number;
}

let github: FakeGitHub;
let kv: FakeKV;
let grants: FakeGrant[];
let env: WebEnv;
let cookie: string;
/** Search by meaning, for the tests that turn it on (a fake embedder instead of Workers AI). */
let semantic: SemanticDeps | undefined;

const PROPOSALS = `# Proposte di regole

Formato di ogni proposta: …

### 2026-12-02 · ChatGPT

- Regola: Quando scrivi codice per i miei progetti, usa TypeScript invece di JavaScript
- Dove: \`context.md\`
- Quando si applica: ogni volta che scrivi codice
- Perché: i progetti attivi sono in TypeScript

### 2026-12-03 · Claude lavoro

Rispondi in modo conciso: prima la risposta, poi i dettagli.
`;

beforeEach(async () => {
  // An Italian memory without a wizard installation: its file names (progetti/, proposte.md) give its language.
  github = new FakeGitHub({
    "context.md": "# Chi sono\n\n## Regole globali\n\nValgono ovunque.\n\n- Rispondi in italiano.\n\n## Progetti attivi\n\n- String Tuner\n",
    "progetti/string-tuner.md": "# String Tuner\n\nAccordatore.\n",
    "proposte.md": PROPOSALS,
  });
  kv = new FakeKV();
  grants = [];
  env = {
    PUBLIC_URL: BASE,
    MEMORY_REPO: github.repo,
    MEMORY_BRANCH: "main",
    GITHUB_TOKEN: github.token,
    ALLOWED_GITHUB_USER_ID: "42",
    GITHUB_CLIENT_ID: "client",
    GITHUB_CLIENT_SECRET: "secret",
    OAUTH_KV: kv,
    OAUTH_PROVIDER: {
      listUserGrants: async (userId: string) => ({ items: grants.filter((g) => g.userId === userId) as never[] }),
      revokeGrant: async (grantId: string, userId: string) => {
        grants = grants.filter((g) => !(g.id === grantId && g.userId === userId));
      },
    },
  };
  cookie = (await createSession(env, { id: "42", login: "me" })).split(";")[0]!;
});

async function web(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const init: RequestInit = { method, headers: { Cookie: cookie, "Sec-Fetch-Site": "same-origin", ...headers } };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
    (init.headers as Record<string, string>)["Content-Type"] = "application/json";
  }
  const response = await handleWeb(new Request(`${BASE}${path}`, init), env, { fetch: github.fetch, semantic });
  const data = response.headers.get("Content-Type")?.includes("json") ? ((await response.json()) as Record<string, any>) : {};
  return { status: response.status, data, headers: response.headers };
}

async function readFile(path: string) {
  return (await web("GET", `/api/file?path=${encodeURIComponent(path)}`)).data as { content: string; version: string };
}

async function mcpCall(name: string, args: Record<string, unknown>, props: Partial<AuthProps> = {}) {
  const who: AuthProps = { githubId: "42", login: "me", label: "Claude lavoro", clientName: "Claude", ...props };
  const transport = new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), {
    fetch: (url, init) =>
      handleMcp(new Request(url, init), env, { props: who, scope: ["memory:read", "memory:write"] }, { fetch: github.fetch, semantic }),
  });
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(transport);
  const result = await client.callTool({ name, arguments: args });
  await client.close();
  return {
    text: (result.content as Array<{ text: string }>).map((c) => c.text).join("\n"),
    isError: result.isError === true,
  };
}

describe("web sessions", () => {
  it("requires a session, and checks the account against the current configuration", async () => {
    const anonymous = await handleWeb(new Request(`${BASE}/api/session`), env, { fetch: github.fetch });
    assert.equal(anonymous.status, 401);
    const me = await web("GET", "/api/session");
    assert.equal(me.status, 200);
    assert.equal(me.data.login, "me");
    assert.equal(me.data.mcpUrl, `${BASE}/mcp`);
    assert.equal(me.data.memoryLang, "it");
    env.ALLOWED_GITHUB_USER_ID = "7";
    assert.equal((await web("GET", "/api/session")).status, 401);
  });

  it("refuses writes that do not come from the app itself", async () => {
    const body = { path: "nuova.md", content: "# Nuova\n" };
    assert.equal((await web("PUT", "/api/file", body, { "Sec-Fetch-Site": "cross-site" })).status, 403);
    const noFetchMetadata = await handleWeb(
      new Request(`${BASE}/api/file`, {
        method: "PUT",
        headers: { Cookie: cookie, "Content-Type": "application/json", Origin: "https://evil.example" },
        body: JSON.stringify(body),
      }),
      env,
      { fetch: github.fetch },
    );
    assert.equal(noFetchMetadata.status, 403);
    assert.equal(github.files.has("nuova.md"), false);
  });

  it("logs out by forgetting the session", async () => {
    const out = await web("POST", "/api/logout");
    assert.equal(out.status, 200);
    assert.match(out.headers.get("Set-Cookie") ?? "", /Max-Age=0/);
    assert.equal((await web("GET", "/api/session")).status, 401);
  });

  it("starts the GitHub sign-in tied to this browser, and rejects a foreign answer", async () => {
    const login = await handleWeb(new Request(`${BASE}/login`), env);
    assert.equal(login.status, 302);
    const location = new URL(login.headers.get("Location")!);
    assert.equal(location.origin, "https://github.com");
    // The same callback as the assistants' sign-in: a GitHub OAuth app may accept only that exact URL.
    assert.equal(location.searchParams.get("redirect_uri"), `${BASE}/callback`);
    assert.equal(location.searchParams.get("code_challenge_method"), "S256");
    assert.match(login.headers.get("Set-Cookie") ?? "", /^__Host-oam-login=w\.[\w-]+; Path=\/; .*HttpOnly; Secure; SameSite=Lax/);

    const state = location.searchParams.get("state")!;
    const loginCookie = login.headers.get("Set-Cookie")!.split(";")[0]!;
    // Back on /callback: the web sign-in's state starts with "w.", even once the login cookie has expired...
    assert.equal(isWebRoute(new Request(`${BASE}/callback?state=${state}&code=abc`, { headers: { Cookie: loginCookie } })), true);
    assert.equal(isWebRoute(new Request(`${BASE}/callback?state=${state}&code=abc`)), true);
    // ...while the assistants' states (made by the OAuth library) never contain a dot.
    assert.equal(isWebRoute(new Request(`${BASE}/callback?state=AbC-123_x&code=abc`, { headers: { Cookie: loginCookie } })), false);

    // Without this browser's cookie the answer is refused, and the page says the sign-in expired.
    const foreign = await handleWeb(new Request(`${BASE}/callback?state=${state}&code=abc`), env);
    assert.equal(foreign.status, 302);
    assert.equal(foreign.headers.get("Location"), "/?signin=expired");
    const cancelled = await handleWeb(new Request(`${BASE}/callback?state=${state}&error=access_denied`, { headers: { Cookie: loginCookie } }), env);
    assert.equal(cancelled.headers.get("Location"), "/?signin=cancelled");
  });
});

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
    assert.equal(github.commits[0]!.message.split("\n")[0], "Proposta approvata: Scrivi il codice in TypeScript.");
    assert.equal(github.commits[1]!.message.split("\n")[0], "Nuova regola: Scrivi il codice in TypeScript.");

    const again = await web("POST", "/api/proposals/approve", { id: proposal.id });
    assert.equal(again.status, 409);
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
    assert.deepEqual(rulesOf("## Regole globali\n\n- Uno.\n- …  Quando: …\n* Due.\n", "context.md"), ["Uno.", "Due."]);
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
    assert.deepEqual(change.match, { path: "Regole globali › Risposte", n: 1, text: "Rispondi in italiano." });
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
      github.commits.slice(0, 6).map((c) => c.message.split("\n")[0]),
      [
        "Proposta approvata: Sii conciso",
        "Regola tolta: Sii conciso.",
        "Proposta approvata: Rispondi in italiano; codice e commit in inglese.",
        "Regola cambiata: Rispondi in italiano; codice e commit in inglese.",
        "Proposta approvata: Niente emoji.",
        "Nuova regola: Niente emoji.",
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
    assert.deepEqual(change.match, { path: "Mappa della memoria", n: null, text: "Lezioni tecniche · `lezioni.md`, con memory_append" });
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

  it("refuses to change a line that is gone, and can add it as a new rule instead", async () => {
    github.externalEdit("proposte.md", "# Proposte di regole\n\n### 2026-12-04 · ChatGPT\n\n- Regola: Usa gli spazi\n- Sostituisce: Usa le tab\n");
    const { data } = await web("GET", "/api/proposals");
    assert.equal(data.pending[0].match, null);
    assert.equal((await web("POST", "/api/proposals/approve", { id: data.pending[0].id })).status, 409);
    assert.equal((await web("POST", "/api/proposals/approve", { id: data.pending[0].id, kind: "add" })).status, 200);
    assert.match(github.text("context.md")!, /- Rispondi in italiano\.\n- Usa gli spazi\.\n/);
  });
});

describe("editing a note line by line, and moving it", () => {
  const read = async (path: string) => (await web("GET", `/api/file?path=${encodeURIComponent(path)}`)).data;

  it("changes, adds and deletes a rule from its card, and ticks a next step", async () => {
    const path = "progetti/string-tuner.md";
    github.externalEdit(path, "# String Tuner\n\n## Regole del progetto\n\n- Usa pnpm. Quando: build.\n\n## Prossimi passi\n\n- [ ] Calibrare il microfono\n");
    let file = await read(path);
    const change = { path, version: file.version, op: "change", line: 4, rule: "Usa pnpm, non npm", when: "installazione e build", why: "il lockfile è pnpm" };
    assert.equal((await web("POST", "/api/line", change)).status, 200);
    assert.equal((await web("POST", "/api/line", change)).status, 409, "a stale version is refused");
    file = await read(path);
    assert.equal((await web("POST", "/api/line", { path, version: file.version, op: "add", group: "Regole del progetto", rule: "Niente Yarn" })).status, 200);
    file = await read(path);
    assert.equal((await web("POST", "/api/line", { path, version: file.version, op: "tick", line: 9, done: true })).status, 200);
    assert.equal(
      github.text(path),
      "# String Tuner\n\n## Regole del progetto\n\n- Usa pnpm, non npm. Quando: installazione e build. Perché: il lockfile è pnpm.\n- Niente Yarn.\n\n## Prossimi passi\n\n- [x] Calibrare il microfono\n",
    );
    file = await read(path);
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
    assert.deepEqual(result.data, { added: 3, duplicates: 1, sensitive: 1 });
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

describe("the memory's language without a wizard installation", () => {
  const ENGLISH_PROPOSALS = `# Rule proposals

Format of each proposal: …

### 2026-12-02 · ChatGPT

- Rule: Use pnpm, not npm
- Where: \`projects/string-tuner.md\`
- When: installing and building
- Why: the lockfile is pnpm

### 2026-12-03 · Claude work

Answer concisely: the answer first, then the details.
`;
  const subject = (index = 0) => github.commits[index]!.message.split("\n")[0];

  beforeEach(() => {
    github = new FakeGitHub({
      "context.md": "# About me\n\n## Global rules\n\n- Answer in English.\n",
      "projects/string-tuner.md": "# String Tuner\n\nA guitar tuner.\n",
      "proposals.md": ENGLISH_PROPOSALS,
    });
  });

  it("writes an English memory's commit subjects and rules in English, from one snapshot per request", async () => {
    assert.equal((await web("GET", "/api/session")).data.memoryLang, "en");

    let heads = github.count("GET /commits/main");
    const { data } = await web("GET", "/api/proposals");
    assert.equal(github.count("GET /commits/main"), heads + 1);
    assert.equal(data.proposalsFile, "proposals.md");
    const [pnpm, concise] = data.pending;
    const line = "Use pnpm, not npm. When: installing and building. Why: the lockfile is pnpm.";
    assert.deepEqual([pnpm.target, pnpm.section, pnpm.line], ["projects/string-tuner.md", "Project rules", line]);
    assert.deepEqual([concise.target, concise.section], ["context.md", "Global rules"]);

    heads = github.count("GET /commits/main");
    const approved = await web("POST", "/api/proposals/approve", { id: pnpm.id });
    assert.equal(approved.status, 200, JSON.stringify(approved.data));
    assert.equal(github.count("GET /commits/main"), heads + 1);
    assert.equal(github.text("projects/string-tuner.md"), `# String Tuner\n\nA guitar tuner.\n\n## Project rules\n\n- ${line}\n`);
    assert.deepEqual([subject(1), subject(0)], [`New rule: ${line}`, `Proposal approved: ${line}`]);

    assert.equal((await web("POST", "/api/proposals/discard", { id: concise.id })).status, 200);
    assert.equal(subject(), "Proposal discarded: Answer concisely: the answer first, then the details.");
    const decided = (await web("GET", "/api/proposals")).data.decided as Array<{ decision: string }>;
    assert.deepEqual(decided.map((d) => d.decision), ["discarded", "approved"]);

    assert.equal((await web("PUT", "/api/file", { path: "projects/plant-care.md", content: "# Plant Care\n" })).status, 200);
    assert.equal(subject(), "Create projects/plant-care.md");
    let { version } = await readFile("projects/plant-care.md");
    assert.equal((await web("PUT", "/api/file", { path: "projects/plant-care.md", content: "# Plant Care\n\nPaused.\n", version })).status, 200);
    assert.equal(subject(), "Update projects/plant-care.md");
    ({ version } = await readFile("projects/plant-care.md"));
    assert.equal((await web("DELETE", `/api/file?path=projects/plant-care.md&version=${version}`)).status, 200);
    assert.equal(subject(), "Delete projects/plant-care.md");
  });

  it("falls back to English when the file names do not tell the language", async () => {
    github = new FakeGitHub({ "context.md": "# Chi sono\n\n- Rispondi in italiano.\n", "appunti.md": "# Appunti\n" });
    assert.equal((await web("GET", "/api/session")).data.memoryLang, "en");
    assert.equal((await web("GET", "/api/memory")).data.proposalsFile, "proposals.md");
    assert.equal((await web("PUT", "/api/file", { path: "idee.md", content: "# Idee\n" })).status, 200);
    assert.equal(subject(), "Create idee.md");
  });

  it("still opens the session when GitHub refuses the token", async () => {
    env.GITHUB_TOKEN = "revoked";
    const me = await web("GET", "/api/session");
    assert.equal(me.status, 200);
    assert.deepEqual([me.data.login, me.data.memoryLang], ["me", "en"]);
  });
});

describe("token connections", () => {
  /** A cloud agent's call, as the AGENTS.md block sends it. */
  async function tokenCall(token: string) {
    const request = new Request(`${BASE}/mcp`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "memory_context", arguments: {} } }),
    });
    return (await handleTokenMcp(request, env, { fetch: github.fetch }))?.status;
  }
  const keysOf = (connectionId: string) => [...kv.data.keys()].filter((key) => key.endsWith(`:${connectionId}`));

  it("creates a token connection, lists it like the others and revokes it", async () => {
    grants.push({ id: "g1", clientId: "c1", userId: "42", scope: ["memory:read", "memory:write"], metadata: { label: "Claude lavoro", clientName: "Claude", connectionId: "conn-1" }, createdAt: 1_764_700_000 });
    const created = await web("POST", "/api/connections/tokens", { label: "  Codex\ncloud  " });
    assert.equal(created.status, 200);
    assert.equal(created.data.label, "Codex cloud");
    assert.match(created.data.token, /^oam_[A-Za-z0-9_-]{43}$/);
    const id = created.data.id as string;

    const list = (await web("GET", "/api/connections")).data.connections as Array<Record<string, unknown>>;
    const token = list.find((c) => c.id === id)!;
    assert.deepEqual([token.kind, token.label, token.clientName, token.canWrite, token.mode, token.folders], ["token", "Codex cloud", "Token", true, "write", null]);
    assert.equal(list.find((c) => c.id === "g1")!.kind, "oauth");
    assert.equal(JSON.stringify(list).includes(created.data.token), false, "the token is shown only once");

    assert.equal(await tokenCall(created.data.token), 200);
    assert.equal((await web("POST", "/api/connections/rename", { id, label: "Codex blog" })).status, 200);
    assert.equal((await web("POST", "/api/connections/access", { id, mode: "propose", folders: null })).status, 200);
    assert.deepEqual(keysOf(id).sort(), [`connection-access:v1:${id}`, `connection-name:v1:${id}`, `usage:v1:${id}`]);

    assert.equal((await web("POST", "/api/connections/revoke", { id })).status, 200);
    assert.equal(await tokenCall(created.data.token), 401);
    assert.deepEqual(keysOf(id), []);
    assert.equal((await web("GET", "/api/connections")).data.connections.some((c: { id: string }) => c.id === id), false);
    assert.equal((await web("POST", "/api/connections/revoke", { id })).status, 404);
    assert.deepEqual(grants.map((g) => g.id), ["g1"], "OAuth grants untouched");
  });

  it("renames a token connection, sets its access both ways and previews it", async () => {
    const { id } = (await web("POST", "/api/connections/tokens", { label: "Codex cloud" })).data;
    assert.equal((await web("POST", "/api/connections/rename", { id, label: "Codex blog" })).status, 200);
    assert.equal((await web("GET", "/api/connections")).data.connections[0].label, "Codex blog");
    const lowered = await web("POST", "/api/connections/access", { id, mode: "read", folders: ["progetti"] });
    assert.deepEqual([lowered.status, lowered.data.mode, lowered.data.folders], [200, "read", ["progetti/"]]);
    assert.match((await web("GET", `/api/connections/preview?id=${id}`)).data.text, /"Codex blog" \(Token\) · read only/);
    const raised = await web("POST", "/api/connections/access", { id, mode: "write", folders: null });
    assert.deepEqual([raised.status, raised.data.mode], [200, "write"], "the owner granted it, so the owner can raise it");
  });

  it(`refuses an empty name, the ${MAX_TOKENS + 1}st token and other sites`, async () => {
    assert.equal((await web("POST", "/api/connections/tokens", { label: "   " })).status, 400);
    assert.equal((await web("POST", "/api/connections/tokens", { label: "Codex" }, { "Sec-Fetch-Site": "cross-site" })).status, 403);
    for (let i = 0; i < MAX_TOKENS; i++) assert.equal((await web("POST", "/api/connections/tokens", { label: `Agent ${i}` })).status, 200);
    const refused = await web("POST", "/api/connections/tokens", { label: "One too many" });
    assert.deepEqual([refused.status, refused.data.code], [400, "tooManyTokens"]);
    assert.match(refused.data.error, /20 token/);
  });

  it("regenerates a token connection's token, keeping its name, access and history", async () => {
    grants.push({ id: "g1", clientId: "c1", userId: "42", scope: ["memory:read", "memory:write"], metadata: { label: "Claude lavoro", clientName: "Claude", connectionId: "conn-1" }, createdAt: 1_764_700_000 });
    const created = (await web("POST", "/api/connections/tokens", { label: "Codex cloud" })).data;
    await web("POST", "/api/connections/access", { id: created.id, mode: "propose", folders: null });
    assert.equal(await tokenCall(created.token), 200);

    const regenerated = await web("POST", "/api/connections/regenerate", { id: created.id });
    assert.equal(regenerated.status, 200);
    assert.equal(regenerated.data.id, created.id);
    assert.match(regenerated.data.token, /^oam_[A-Za-z0-9_-]{43}$/);
    assert.notEqual(regenerated.data.token, created.token);
    assert.equal(await tokenCall(created.token), 401, "the old token stops working");
    assert.equal(await tokenCall(regenerated.data.token), 200);

    const token = (await web("GET", "/api/connections")).data.connections.find((c: { id: string }) => c.id === created.id);
    assert.deepEqual([token.label, token.mode], ["Codex cloud", "propose"]);
    assert.ok(token.lastUsed, "its history stays");
    assert.equal((await web("POST", "/api/connections/regenerate", { id: "g1" })).status, 404, "OAuth connections have no token to regenerate");
    assert.equal((await web("POST", "/api/connections/regenerate", { id: "nope" })).status, 404);
    assert.equal((await web("POST", "/api/connections/regenerate", { id: created.id }, { "Sec-Fetch-Site": "cross-site" })).status, 403);
  });

  it("keeps a token's name to one line of 40 characters, like a rename", async () => {
    const created = await web("POST", "/api/connections/tokens", { label: `  ${"x".repeat(60)}\nCodex  ` });
    assert.equal(created.status, 200);
    assert.equal(created.data.label, `${"x".repeat(39)}…`);
  });

  it("forgets an expired token", async () => {
    const created = (await web("POST", "/api/connections/tokens", { label: "Codex cloud" })).data;
    assert.equal((await web("GET", "/api/connections")).data.connections.length, 1);
    kv.data.delete(`token:v1:${await hashToken(created.token)}`); // KV dropped it after 90 days unused
    assert.equal((await web("GET", "/api/connections")).data.connections.length, 0);
    assert.equal((await web("POST", "/api/connections/revoke", { id: created.id })).status, 404);
  });
});

describe("connections", () => {
  it("lists connections with their last use, and revokes them", async () => {
    grants.push(
      { id: "g1", clientId: "c1", userId: "42", scope: ["memory:read", "memory:write"], metadata: { label: "Claude lavoro", clientName: "Claude", connectionId: "conn-1" }, createdAt: 1_764_700_000 },
      { id: "g2", clientId: "c2", userId: "42", scope: ["memory:read"], metadata: { label: "Gemini CLI", clientName: "gemini-cli", connectionId: "conn-2" }, createdAt: 1_764_600_000 },
      { id: "g3", clientId: "c3", userId: "99", scope: ["memory:read"], metadata: { label: "Someone else" }, createdAt: 1_764_600_000 },
    );
    await mcpCall("memory_search", { query: "accordatore" }, { connectionId: "conn-1" });
    await mcpCall("memory_search", { query: "accordatore" }, { connectionId: "conn-1" }); // same 10-minute period

    const { data } = await web("GET", "/api/connections");
    assert.deepEqual(
      data.connections.map((c: { id: string; label: string; canWrite: boolean }) => [c.id, c.label, c.canWrite]),
      [["g1", "Claude lavoro", true], ["g2", "Gemini CLI", false]],
    );
    assert.ok(data.connections[0].lastUsed);
    assert.equal(data.connections[0].activity.length, 14);
    assert.equal(data.connections[0].activity.at(-1), 1);
    assert.deepEqual([data.connections[0].chats, data.connections[0].lastLoaded], [{ chats: 1, loaded: 0, first: 0, saved: 0 }, null]);
    assert.equal(data.connections[1].lastUsed, null);

    assert.equal((await web("POST", "/api/connections/revoke", { id: "g1" })).status, 200);
    assert.deepEqual(grants.map((g) => g.id), ["g2", "g3"]);
    assert.equal(kv.data.has("usage:v1:conn-1"), false);
    assert.equal((await web("POST", "/api/connections/revoke", { id: "g3" })).status, 404);
  });

  it("counts the chats that load the memory and save to it, only when a write went through", async () => {
    grants.push({ id: "g1", clientId: "c1", userId: "42", scope: ["memory:read", "memory:write"], metadata: { label: "Claude lavoro", clientName: "Claude", connectionId: "conn-1" }, createdAt: 1_764_700_000 });
    await mcpCall("memory_context", {}, { connectionId: "conn-1" });
    assert.equal((await mcpCall("memory_write", { path: "../outside.md", content: "# No\n", reason: "Try" }, { connectionId: "conn-1" })).isError, true);
    let [connection] = (await web("GET", "/api/connections")).data.connections;
    assert.deepEqual(connection.chats, { chats: 1, loaded: 1, first: 1, saved: 0 });
    assert.ok(connection.lastLoaded);

    assert.equal((await mcpCall("memory_write", { path: "loop.md", content: "# Loop\n", reason: "Save the session" }, { connectionId: "conn-1" })).isError, false);
    [connection] = (await web("GET", "/api/connections")).data.connections;
    assert.deepEqual(connection.chats, { chats: 1, loaded: 1, first: 1, saved: 1 });
  });

  it("changes what a connection may do and see, never past its consent, and previews what it receives", async () => {
    grants.push(
      { id: "g1", clientId: "c1", userId: "42", scope: ["memory:read", "memory:write"], metadata: { label: "Claude lavoro", clientName: "Claude", connectionId: "conn-1" }, createdAt: 1_764_700_000 },
      { id: "g2", clientId: "c2", userId: "42", scope: ["memory:read"], metadata: { label: "Gemini CLI", clientName: "gemini-cli", connectionId: "conn-2" }, createdAt: 1_764_600_000 },
    );
    const set = await web("POST", "/api/connections/access", { id: "g1", mode: "propose", folders: ["progetti", ""] });
    assert.deepEqual([set.status, set.data.mode, set.data.folders], [200, "propose", ["", "progetti/"]]);
    assert.equal((await web("POST", "/api/connections/access", { id: "g2", mode: "write", folders: null })).status, 400, "read-only consent");
    assert.equal((await web("POST", "/api/connections/access", { id: "g1", mode: "admin" })).status, 400);
    assert.equal((await web("POST", "/api/connections/access", { id: "g1", mode: "read", folders: ["../x"] })).status, 400);

    const list = (await web("GET", "/api/connections")).data.connections;
    assert.deepEqual(
      list.map((c: { id: string; mode: string; folders: string[] | null }) => [c.id, c.mode, c.folders]),
      [["g1", "propose", ["", "progetti/"]], ["g2", "read", null]],
    );
    const preview = (await web("GET", "/api/connections/preview?id=g1")).data;
    assert.match(preview.text, /"Claude lavoro" \(Claude\) · propose only/);
    assert.ok(preview.bytes > 100);
    const draft = (await web("GET", `/api/connections/preview?id=g1&mode=read&folders=${encodeURIComponent('["progetti/"]')}`)).data;
    assert.match(draft.text, /· read only[\s\S]*sees only context\.md, proposte\.md and progetti\//);
    assert.equal((await web("GET", "/api/connections/preview?id=g2&mode=write")).data.text.includes("· read only"), true, "never past the consent");

    assert.equal((await web("POST", "/api/connections/revoke", { id: "g1" })).status, 200);
    assert.equal(kv.data.has("connection-access:v1:conn-1"), false);
  });

  it("renames a connection: in the list, in its next commits and in memory_context", async () => {
    grants.push(
      { id: "g1", clientId: "c1", userId: "42", scope: ["memory:read", "memory:write"], metadata: { label: "Claude Desktop Private", clientName: "Claude Code", connectionId: "conn-1" }, createdAt: 1_764_700_000 },
      { id: "g3", clientId: "c3", userId: "99", scope: ["memory:read"], metadata: { label: "Someone else", connectionId: "conn-3" }, createdAt: 1_764_600_000 },
    );
    const renamed = await web("POST", "/api/connections/rename", { id: "g1", label: "  Claude Code   home  " });
    assert.deepEqual([renamed.status, renamed.data.label], [200, "Claude Code home"]);
    const list = await web("GET", "/api/connections");
    assert.equal(list.data.connections[0].label, "Claude Code home");

    // The token still carries the old name: the new one wins in commits and in the context.
    const who = { label: "Claude Desktop Private", clientName: "Claude Code", connectionId: "conn-1" };
    const saved = await mcpCall("memory_append", { path: "diario/2026-12.md", text: "Prova", reason: "Note di sessione" }, who);
    assert.equal(saved.isError, false, saved.text);
    assert.match(github.commits[0]!.message, /\nvia: Claude Code home · Claude Code$/);
    assert.match((await mcpCall("memory_context", {}, who)).text, /This connection: "Claude Code home"/);

    // Empty names, other accounts' connections and strangers are refused.
    assert.equal((await web("POST", "/api/connections/rename", { id: "g1", label: "   " })).status, 400);
    assert.equal((await web("POST", "/api/connections/rename", { id: "g3", label: "Mine" })).status, 404);
    assert.equal((await web("POST", "/api/connections/rename", { id: "g1", label: "X" }, { "Sec-Fetch-Site": "cross-site" })).status, 403);

    // Revoking forgets the name too.
    await web("POST", "/api/connections/revoke", { id: "g1" });
    assert.equal(kv.data.has("connection-name:v1:conn-1"), false);
  });
});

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
    semantic = { engine: engineOf(new WebAssembly.Module(readFileSync(new URL("../src/search.wasm", import.meta.url)))), embed: fakeEmbedder().embed };
  });
  afterEach(() => {
    semantic = undefined;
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
