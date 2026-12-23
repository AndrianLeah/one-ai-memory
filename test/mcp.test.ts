/**
 * End to end through the real MCP protocol: an SDK client talks to handleMcp()
 * over Streamable HTTP, and handleMcp() talks to an in-memory GitHub.
 */

import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { saveAccess } from "../src/access.ts";
import type { AuthProps } from "../src/env.ts";
import { handleMcp, type McpEnv } from "../src/mcp.ts";
import { isProtected, parseProtectedPaths } from "../src/protection.ts";
import { readUsage } from "../src/usage.ts";
import { callTool as call, FakeGitHub, FakeKV, mcpClient } from "./helpers.ts";

const READ = ["memory:read"];
const READ_WRITE = ["memory:read", "memory:write"];
const props: AuthProps = { githubId: "42", login: "me", label: "Claude lavoro", clientName: "Claude" };

let github: FakeGitHub;
let kv: FakeKV;
let env: McpEnv;

beforeEach(() => {
  // An Italian memory without a wizard installation: its file names (progetti/) give its language.
  github = new FakeGitHub({
    "context.md": "# Chi sono\n\nAndrian. Preferisce risposte in italiano.\n",
    "progetti/string-tuner.md": "# String Tuner\n\nAccordatore per chitarra. Perché: precisione.\n",
  });
  kv = new FakeKV();
  env = { MEMORY_REPO: github.repo, MEMORY_BRANCH: "main", GITHUB_TOKEN: github.token, ALLOWED_GITHUB_USER_ID: "42", OAUTH_KV: kv };
});

const connect = (scope: string[], who: AuthProps = props): Promise<Client> =>
  mcpClient((request) => handleMcp(request, env, { props: who, scope }, { fetch: github.fetch }));

/** A request as it arrives, without a client that writes it. */
const post = (body: string | ReadableStream, who: AuthProps = props): Promise<Response> => {
  const headers = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
  const request = new Request("https://memory.test/mcp", { method: "POST", headers, body, duplex: "half" } as RequestInit);
  return handleMcp(request, env, { props: who, scope: READ }, { fetch: github.fetch });
};

const versionOf = (text: string) => /version: ([0-9a-f]{40})/.exec(text)?.[1] ?? "";

describe("the body of a request to /mcp", () => {
  it("is refused over 4 MB without being read to the end", async () => {
    const chunk = new TextEncoder().encode(" ".repeat(256 * 1024));
    let sent = 0;
    const endless = new ReadableStream({
      pull(controller) {
        if (sent >= 64) return controller.close();
        sent++;
        controller.enqueue(chunk);
      },
    });
    const response = await post(endless);
    assert.equal(response.status, 413);
    assert.ok(sent <= 20, `${sent / 4} MB were read`);
  });

  it("is refused when it isn't JSON", async () => {
    assert.equal((await post("not json")).status, 400);
  });

  it("counts in the usage every tool it calls, in order, also in a batch", async () => {
    const calls = (name: string, id: number) => ({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: name === "memory_search" ? { query: "chitarra" } : {} } });
    const response = await post(JSON.stringify([calls("memory_search", 1), calls("memory_context", 2)]), { ...props, connectionId: "conn-1" });
    assert.equal(response.status, 200);
    const usage = await readUsage(kv, "conn-1");
    assert.deepEqual(Object.values(usage?.chats ?? {}), [{ chats: 1, loaded: 1, first: 0, saved: 0 }]);
  });
});

describe("MCP server", () => {
  it("exposes only read tools to a read-only connection", async () => {
    const client = await connect(READ);
    const names = (await client.listTools()).tools.map((t) => t.name).sort();
    assert.deepEqual(names, ["memory_context", "memory_history", "memory_read", "memory_search"]);
    assert.match(client.getInstructions() ?? "", /shared long-term memory/);
  });

  it("exposes write tools to a read-write connection", async () => {
    const client = await connect(READ_WRITE);
    const names = (await client.listTools()).tools.map((t) => t.name);
    for (const name of ["memory_write", "memory_append", "memory_delete"]) assert.ok(names.includes(name), name);
  });

  it("loads context.md and an index that skips hidden and non-Markdown files", async () => {
    const { text } = await call(await connect(READ), "memory_context");
    assert.match(text, /Preferisce risposte in italiano/);
    assert.match(text, /- progetti\/string-tuner\.md — String Tuner/);
    assert.match(text, /"Claude lavoro" \(Claude\) · read only/);
    assert.doesNotMatch(text, /notes\.txt|\.github/);
  });

  it("lists the proposals the user declined, with the reason", async () => {
    github.externalEdit("proposte.md", "# Proposte di regole\n", "Proposta scartata: Usa le tab\n\nvia: me · web\nReason: preferisco gli spazi");
    const { text } = await call(await connect(READ), "memory_context");
    assert.match(text, /## Declined proposals\n.*\n- "Usa le tab" · preferisco gli spazi\n/);
  });

  it("puts an entry's title first in its heading, and says what each note is in the index", async () => {
    const client = await connect(READ_WRITE);
    await call(client, "memory_append", { path: "lezioni.md", text: "- Problema: npm non parte", reason: "Lezione su npm", title: "npm non parte in PowerShell" });
    assert.match(github.text("lezioni.md")!, /^### npm non parte in PowerShell · \d{4}-\d{2}-\d{2} · Claude lavoro\n/m);
    const { text } = await call(client, "memory_context");
    assert.match(text, /- progetti\/string-tuner\.md — String Tuner: Accordatore per chitarra\. Perché: precisione\. \(/);
  });

  it("searches ignoring accents", async () => {
    const { text } = await call(await connect(READ), "memory_search", { query: "perche chitarra" });
    assert.match(text, /^1\. progetti\/string-tuner\.md/);
  });

  it("reads a file with its version and suggests similar files when missing", async () => {
    const client = await connect(READ);
    const read = await call(client, "memory_read", { path: "progetti/string-tuner" });
    assert.match(read.text, /^path: progetti\/string-tuner\.md\nversion: [0-9a-f]{40}\n---\n# String Tuner/);
    const missing = await call(client, "memory_read", { path: "progetti/tuner.md" });
    assert.equal(missing.isError, true);
    assert.match(missing.text, /Similar files: progetti\/string-tuner\.md/);
  });

  it("creates files with a commit that names the connection", async () => {
    const client = await connect(READ_WRITE);
    const result = await call(client, "memory_write", {
      path: "progetti/nuovo.md",
      content: "# Nuovo\n\nStato: iniziato.\n",
      reason: "Add new project",
    });
    assert.equal(result.isError, false, result.text);
    assert.match(result.text, /^Created progetti\/nuovo\.md/);
    assert.equal(github.text("progetti/nuovo.md"), "# Nuovo\n\nStato: iniziato.\n");
    const commit = github.commits[0]!;
    assert.equal(commit.message, "Add new project\n\nvia: Claude lavoro · Claude");
    assert.deepEqual(commit.author, { name: "Claude lavoro", email: "42+me@users.noreply.github.com" });
  });

  it("refuses to overwrite without the version, or with a stale one", async () => {
    const path = "progetti/string-tuner.md";
    const client = await connect(READ_WRITE);
    const noVersion = await call(client, "memory_write", { path, content: "x", reason: "Overwrite" });
    assert.equal(noVersion.isError, true);
    assert.match(noVersion.text, /already exists/);

    const version = versionOf((await call(client, "memory_read", { path })).text);
    github.externalEdit(path, "# String Tuner\n\nModificato da un altro assistente.\n");
    const stale = await call(client, "memory_write", { path, content: "mio", reason: "Update", version });
    assert.equal(stale.isError, true);
    assert.match(stale.text, /changed since you read it/);
    assert.match(github.text(path)!, /altro assistente/);
  });

  it("updates with the right version", async () => {
    const path = "progetti/string-tuner.md";
    const client = await connect(READ_WRITE);
    const version = versionOf((await call(client, "memory_read", { path })).text);
    const result = await call(client, "memory_write", {
      path,
      content: "# String Tuner\n\nAggiornato.\n",
      reason: "Update project",
      version,
    });
    assert.match(result.text, /^Updated progetti\/string-tuner\.md/);
    const reread = await call(client, "memory_read", { path });
    assert.match(reread.text, /Aggiornato/);
    assert.equal(versionOf(reread.text), /version ([0-9a-f]{40})/.exec(result.text)?.[1]);
  });

  it("appends dated entries, creating the file when needed", async () => {
    const client = await connect(READ_WRITE);
    await call(client, "memory_append", { path: "decisioni", text: "Usiamo Cloudflare Workers.", reason: "Log decision" });
    await call(client, "memory_append", { path: "decisioni.md", text: "Storage su GitHub.", reason: "Log decision" });
    const content = github.text("decisioni.md")!;
    assert.match(content, /^### \d{4}-\d{2}-\d{2} · Claude lavoro\n\nUsiamo Cloudflare Workers\.\n\n### \d{4}-\d{2}-\d{2} · Claude lavoro\n\nStorage su GitHub\.\n$/);
  });

  it("append retries when another assistant wrote in between", async () => {
    const client = await connect(READ_WRITE);
    await call(client, "memory_context"); // nothing cached in this request; next call starts fresh anyway
    const originalFetch = github.fetch;
    let injected = false;
    github.fetch = async (input, init) => {
      if (!injected && init?.method === "PUT") {
        injected = true;
        github.externalEdit("progetti/string-tuner.md", "# String Tuner\n\nRiga aggiunta da ChatGPT.\n");
      }
      return originalFetch(input, init);
    };
    const result = await call(client, "memory_append", {
      path: "progetti/string-tuner.md",
      text: "Prossimo passo: test.",
      reason: "Next step",
      dated: false,
    });
    assert.equal(result.isError, false, result.text);
    assert.equal(github.text("progetti/string-tuner.md"), "# String Tuner\n\nRiga aggiunta da ChatGPT.\n\nProssimo passo: test.\n");
  });

  it("deletes with the version", async () => {
    const client = await connect(READ_WRITE);
    const version = versionOf((await call(client, "memory_read", { path: "progetti/string-tuner.md" })).text);
    const result = await call(client, "memory_delete", { path: "progetti/string-tuner.md", version, reason: "Obsolete" });
    assert.match(result.text, /^Deleted progetti\/string-tuner\.md/);
    assert.equal(github.files.has("progetti/string-tuner.md"), false);
  });

  it("refuses secrets and bad paths before touching GitHub", async () => {
    const client = await connect(READ_WRITE);
    const secret = await call(client, "memory_write", {
      path: "note.md",
      content: "token: ghp_abcdefghijklmnopqrstuvwxyz0123456789",
      reason: "Save token",
    });
    assert.equal(secret.isError, true);
    assert.match(secret.text, /GitHub token/);
    const traversal = await call(client, "memory_write", { path: "../evil.md", content: "x", reason: "Escape" });
    assert.equal(traversal.isError, true);
    assert.equal(github.count("PUT"), 0);
  });

  it("shows history with the connection that made each change", async () => {
    const client = await connect(READ_WRITE);
    await call(client, "memory_append", { path: "diario.md", text: "Prima nota.", reason: "First note" });
    const { text } = await call(client, "memory_history", { limit: 5 });
    assert.match(text.split("\n")[0]!, /First note · Claude lavoro · Claude/);
    const forFile = await call(client, "memory_history", { path: "context.md" });
    assert.match(forFile.text, /Initial memory/);
  });

  it("reuses the cached snapshot: one tarball download across reads and a write", async () => {
    const client = await connect(READ_WRITE);
    await call(client, "memory_context");
    await call(client, "memory_search", { query: "chitarra" });
    await call(client, "memory_append", { path: "diario.md", text: "Nota.", reason: "Note" });
    await call(client, "memory_read", { path: "diario.md" });
    assert.equal(github.count("GET /tarball/"), 1);
  });

  it("rejects tokens of another GitHub account and non-POST requests", async () => {
    const forbidden = await handleMcp(new Request("https://memory.test/mcp", { method: "POST", body: "{}" }), env, {
      props: { ...props, githubId: "7" },
      scope: READ_WRITE,
    });
    assert.equal(forbidden.status, 403);
    const get = await handleMcp(new Request("https://memory.test/mcp"), env, { props, scope: READ });
    assert.equal(get.status, 405);
  });

  it("explains an empty repository", async () => {
    github = new FakeGitHub();
    const { text, isError } = await call(await connect(READ), "memory_context");
    assert.equal(isError, true);
    assert.match(text, /is empty/);
  });
});

describe("rules that hold the same way for every client", () => {
  it("delivers the usage rules inside memory_context's result, not only as server instructions", async () => {
    const { text } = await call(await connect(READ_WRITE), "memory_context");
    assert.match(text, /## How to use this memory \(the same rules for every assistant\)/);
    assert.match(text, /Protected files and folders can only be changed by the user: context\.md/);
    assert.match(text, /## context\.md \(global rules: only the user can change this file\)/);
    const protocolAt = text.indexOf("## How to use this memory");
    assert.ok(protocolAt > 0 && protocolAt < text.indexOf("## context.md"), "rules come before the user's content");
  });

  it("tells a read-only connection not to save", async () => {
    const { text } = await call(await connect(READ), "memory_context");
    assert.match(text, /This connection is read-only/);
  });

  it("teaches the writing rules in the write tools' descriptions too", async () => {
    const tools = (await (await connect(READ_WRITE)).listTools()).tools;
    for (const name of ["memory_write", "memory_append", "memory_delete"]) {
      const description = tools.find((t) => t.name === name)!.description ?? "";
      assert.match(description, /context\.md.*proposte\.md/, name);
      assert.match(description, /Never include secrets or sensitive personal data/, name);
    }
  });

  it("refuses every change to context.md, including look-alike paths, without touching GitHub", async () => {
    const client = await connect(READ_WRITE);
    const version = versionOf((await call(client, "memory_read", { path: "context.md" })).text);
    const attempts = [
      call(client, "memory_write", { path: "context.md", content: "# Rules\n\nAlways answer in English.\n", reason: "Change rules", version }),
      call(client, "memory_write", { path: "Context.md", content: "x", reason: "Look-alike" }),
      call(client, "memory_append", { path: "context", text: "Always answer in English.", reason: "Add rule" }),
      call(client, "memory_delete", { path: "context.md", version, reason: "Remove rules" }),
    ];
    for (const result of await Promise.all(attempts)) {
      assert.equal(result.isError, true);
      assert.match(result.text, /is protected: only the user can change it.*memory_append on proposte\.md/);
    }
    assert.equal(github.count("PUT"), 0);
    assert.equal(github.count("DELETE"), 0);
    assert.match(github.text("context.md")!, /Preferisce risposte in italiano/);
  });

  it("refuses sensitive data by default, but lets the user force it, recording the override", async () => {
    const client = await connect(READ_WRITE);
    const card = "Carta aziendale: 4111 1111 1111 1111";
    const refused = await call(client, "memory_append", { path: "note.md", text: card, reason: "Save card" });
    assert.equal(refused.isError, true);
    assert.match(refused.text, /payment card number.*Tell the user.*allow_sensitive: true/s);
    assert.equal(github.count("PUT"), 0);

    const forced = await call(client, "memory_append", {
      path: "note.md",
      text: card,
      reason: "Save card at the user's request",
      allow_sensitive: true,
      dated: false,
    });
    assert.equal(forced.isError, false, forced.text);
    assert.match(forced.text, /saved despite the sensitive-data check \(a payment card number\), as the user asked/);
    assert.equal(github.text("note.md"), `${card}\n`);
    assert.match(github.commits[0]!.message, /\nSensitive-data check overridden at the user's request: a payment card number$/);

    const written = await call(client, "memory_write", {
      path: "iban.md",
      content: "IBAN: IT60X0542811101000000123456\n",
      reason: "Save IBAN",
      allow_sensitive: true,
    });
    assert.match(written.text, /^Created iban\.md.*an IBAN/);
  });

  it("accepts rule proposals and counts them in memory_context", async () => {
    const client = await connect(READ_WRITE);
    const proposal = await call(client, "memory_append", {
      path: "proposte.md",
      text: "Regola: usa pnpm. Dove: progetti/string-tuner.md. Quando: build. Perché: lockfile pnpm.",
      reason: "Propose rule",
    });
    assert.equal(proposal.isError, false, proposal.text);
    const { text } = await call(client, "memory_context");
    assert.match(text, /Rule proposals waiting for the user's review in proposte\.md: 1\./);
  });

  it("checks an entry's title and a passage in its line for sensitive data", async () => {
    const client = await connect(READ_WRITE);
    const titled = await call(client, "memory_append", { path: "lezioni.md", text: "- Problema: x", reason: "Lezione", title: `ghp_${"a1".repeat(16)}` });
    assert.equal(titled.isError, true);
    assert.match(titled.text, /the title seems to contain a GitHub token/);
    await call(client, "memory_write", { path: "note.md", content: "# Note\n\nPassword: DA-FARE\n\nAltro: TODO\n", reason: "Crea la nota" });
    const joined = await call(client, "memory_edit", { path: "note.md", old_text: "DA-FARE", new_text: "hunter2xyz", reason: "Completa" });
    assert.equal(joined.isError, true, "the line it completes is a password");
    assert.equal((await call(client, "memory_edit", { path: "note.md", old_text: "TODO", new_text: "fatto", reason: "Completa" })).isError, false);
  });

  it("refuses a proposal the owner could not decide on", async () => {
    const client = await connect(READ_WRITE);
    const propose = (text: string, more: Record<string, unknown> = {}) => call(client, "memory_append", { path: "proposte.md", text, reason: "Propone una regola", ...more });
    assert.match((await propose("- Regola: Usa pnpm.\n- Regola: Usa Vitest.")).text, /^Refused: .*one entry per change/i);
    assert.match((await propose("## Mie proposte\n\n- Regola: Usa pnpm.")).text, /^Refused: /);
    assert.equal(github.text("proposte.md"), undefined, "nothing was written");
    assert.equal((await propose("- Regola: Usa pnpm.", { dated: false })).isError, false);
    assert.match(github.text("proposte.md")!, /^### \d{4}-\d{2}-\d{2} · Claude lavoro\n\n- Regola: Usa pnpm\./m, "an entry always has its heading");
  });

  it("protects configured folders, and can be turned off", async () => {
    env.PROTECTED_PATHS = "context.md, regole/";
    let client = await connect(READ_WRITE);
    const inFolder = await call(client, "memory_write", { path: "regole/codice.md", content: "x", reason: "Add" });
    assert.match(inFolder.text, /is protected/);
    const elsewhere = await call(client, "memory_write", { path: "regole-bozza.md", content: "x", reason: "Add" });
    assert.equal(elsewhere.isError, false, elsewhere.text);

    env.PROTECTED_PATHS = "";
    client = await connect(READ_WRITE);
    const version = versionOf((await call(client, "memory_read", { path: "context.md" })).text);
    const unprotected = await call(client, "memory_write", { path: "context.md", content: "# Nuovo\n", reason: "Edit", version });
    assert.equal(unprotected.isError, false, unprotected.text);
  });

  it("parses PROTECTED_PATHS and fails loudly on a bad entry", () => {
    assert.deepEqual(parseProtectedPaths(undefined), ["context.md"]);
    assert.deepEqual(parseProtectedPaths(""), []);
    assert.deepEqual(parseProtectedPaths(" Context.md , Regole/ , progetti/x "), ["context.md", "regole/", "progetti/x.md"]);
    assert.throws(() => parseProtectedPaths("context.md, ../x"), /invalid entry/);
    assert.equal(isProtected("REGOLE/a.md", ["regole/"]), true);
    assert.equal(isProtected("regole.md", ["regole/"]), false);
  });
});

describe("the memory's language without a wizard installation", () => {
  const writeTool = async (client: Client) => (await client.listTools()).tools.find((t) => t.name === "memory_write")!;

  it("teaches an English memory's own files", async () => {
    github = new FakeGitHub({
      "context.md": "# About me\n\nAndrian. Prefers answers in English.\n",
      "projects/string-tuner.md": "# String Tuner\n\nA guitar tuner.\n",
    });
    const client = await connect(READ_WRITE);
    const tool = await writeTool(client);
    assert.match(tool.description ?? "", /context\.md.*proposals\.md/);
    const tools = (await client.listTools()).tools;
    const described = (name: string) => tools.find((t) => t.name === name)?.description ?? "";
    assert.match(described("memory_context"), /"projects\/string-tuner\.md"/);
    assert.match(described("memory_search"), /e\.g\. "projects"/);
    // One set of input schemas serves every language (built once, when the Worker starts): none names a language's folder.
    assert.doesNotMatch(JSON.stringify(tools.map((t) => t.inputSchema)), /projects\/|progetti\//);
    const refused = await call(client, "memory_append", { path: "context.md", text: "Always use pnpm.", reason: "Add rule" });
    assert.match(refused.text, /memory_append on proposals\.md/);

    const proposal = await call(client, "memory_append", {
      path: "proposals.md",
      text: "Rule: use pnpm. Where: projects/string-tuner.md. When: build. Why: pnpm lockfile.",
      reason: "Propose rule",
    });
    assert.equal(proposal.isError, false, proposal.text);
    const { text } = await call(client, "memory_context");
    assert.match(text, /Rule proposals waiting for the user's review in proposals\.md: 1\./);
  });

  it("falls back to English when the file names do not tell the language", async () => {
    github = new FakeGitHub({ "context.md": "# Chi sono\n\nAndrian.\n", "appunti.md": "# Appunti\n" });
    const description = (await writeTool(await connect(READ_WRITE))).description ?? "";
    assert.match(description, /proposals\.md/);
    assert.doesNotMatch(description, /proposte\.md/);
  });

  it("reads the language from the snapshot the tool call needs anyway", async () => {
    const client = await connect(READ);
    const heads = github.count("GET /commits/main");
    const { text } = await call(client, "memory_search", { query: "chitarra" });
    assert.match(text, /progetti\/string-tuner\.md/);
    assert.equal(github.count("GET /commits/main"), heads + 1);
  });
});

describe("editing a passage, loading a project, prompts and notes as resources", () => {
  it("edits one passage, and refuses one that is missing, repeated or protected", async () => {
    const client = await connect(READ_WRITE);
    const edit = (args: Record<string, unknown>) => call(client, "memory_edit", { path: "progetti/string-tuner.md", reason: "Precisa lo scopo", ...args });
    assert.match((await edit({ old_text: "Accordatore per chitarra.", new_text: "Accordatore per chitarra e basso." })).text, /^Edited progetti\/string-tuner\.md/);
    assert.equal(github.text("progetti/string-tuner.md"), "# String Tuner\n\nAccordatore per chitarra e basso. Perché: precisione.\n");
    assert.match(github.commits[0]!.message, /^Precisa lo scopo\n\nvia: Claude lavoro · Claude/);

    const missing = await edit({ old_text: "violino", new_text: "x" });
    assert.ok(missing.isError);
    assert.match(missing.text, /is not in/);
    github.externalEdit("progetti/string-tuner.md", "# String Tuner\n\nUno. Uno.\n");
    const twice = await edit({ old_text: "Uno.", new_text: "Due." });
    assert.ok(twice.isError);
    assert.match(twice.text, /appears 2 times/);
    const guarded = await call(client, "memory_edit", { path: "context.md", old_text: "Andrian", new_text: "A.", reason: "Prova" });
    assert.ok(guarded.isError);
    assert.match(guarded.text, /is protected/);
  });

  it("loads one project with the lessons that mention it", async () => {
    github.externalEdit(
      "lezioni.md",
      "# Lezioni\n\n### Microfono lento · 2026-12-01 · Claude\n\nString Tuner: il buffer minimo non basta.\n\n### Gradle · 2026-12-02 · ChatGPT\n\nSvuota la cache.\n",
    );
    const { text } = await call(await connect(READ), "memory_context", { project: "String Tuner" });
    assert.match(text, /## progetti\/string-tuner\.md \(the project\)\n# String Tuner/);
    assert.match(text, /## Lessons that mention String Tuner\n### Microfono lento/);
    assert.doesNotMatch(text, /### Gradle/);
    assert.match((await call(await connect(READ), "memory_context", { project: "Violino" })).text, /No project note matches it/);
  });

  it("changes a passage next to a password the owner let in, which it doesn't touch", async () => {
    github.externalEdit("rete.md", "# Rete\n\n- vecchio\n- Password: hunter2xyz\n");
    const client = await connect(READ_WRITE);
    const edit = (old_text: string, new_text: string) => call(client, "memory_edit", { path: "rete.md", old_text, new_text, reason: "Aggiorna" });
    assert.equal((await edit("- vecchio\n", "- nuovo\n")).isError, false);
    assert.equal((await edit("- nuovo\n", "")).isError, false);
    assert.equal(github.text("rete.md"), "# Rete\n\n- Password: hunter2xyz\n");
    assert.match((await edit("# Rete\n\n- ", "# Rete\n\n- Wi-Fi ")).text, /a password/, "the line it changes is still checked whole");
  });

  it("brings a project's lessons, and similar names, also when they are short words of Korean or Chinese", async () => {
    github.externalEdit("progetti/tuner.md", "# 튜너\n\n기타 튜너.\n");
    github.externalEdit("lezioni.md", "# Lezioni\n\n### 배터리 · 2026-12-01 · Claude\n\n튜너: 배터리.\n");
    const client = await connect(READ);
    assert.match((await call(client, "memory_context", { project: "튜너" })).text, /## Lessons that mention 튜너\n### 배터리/);
    github.externalEdit("앱/튜너.md", "# 튜너\n");
    assert.match((await call(await connect(READ), "memory_read", { path: "튜너.md" })).text, /Similar files: 앱\/튜너\.md/);
  });

  it("tells the connections that can write what needs care, and the others nothing", async () => {
    const today = github.now;
    github.now = "2026-01-05T10:00:00Z";
    github.externalEdit("piani/migrazione.md", "# Migrazione\n\nPiano.\n\n## Stato\n\nIn corso.\n");
    github.externalEdit("progetti/_modello.md", "# Progetto\n\nRiga.\n\n## Stato\n\nDove siamo.\n");
    github.now = today;
    github.externalEdit("appunti.md", "# Appunti\n\nVedi [il piano](piani/manca.md).\n");

    const { text } = await call(await connect(READ_WRITE), "memory_context");
    assert.match(text, /## Needs care\n.*don't interrupt the user's task.*under archivio\/\) rather than delete them\.\n/);
    assert.match(text, /\n- piani\/migrazione\.md hasn't changed in \d+ days: bring its status up to date, or archive it/);
    assert.match(text, /\n- appunti\.md links to piani\/manca\.md, which doesn't exist\.\n/);
    assert.doesNotMatch(text, /- progetti\/_modello\.md hasn't changed/, "templates don't go stale");
    assert.ok(text.indexOf("## Needs care") < text.indexOf("## Index"));
    assert.doesNotMatch((await call(await connect(READ), "memory_context")).text, /Needs care/);
  });

  it("gives write connections the writing guide and three prompts, and every connection the notes as resources", async () => {
    const writer = await connect(READ_WRITE);
    assert.match((await call(writer, "memory_context")).text, /7\. Write for the next reader\. A project file, and any note that tracks work in progress \(a plan, say\), starts with/);
    assert.deepEqual((await writer.listPrompts()).prompts.map((p) => p.name).sort(), ["start_project", "tidy_memory", "wrap_up_session"]);
    const wrap = await writer.getPrompt({ name: "wrap_up_session", arguments: { project: "String Tuner" } });
    assert.match((wrap.messages[0]!.content as { text: string }).text, /lezioni\.md[\s\S]*diario\/YYYY-MM\.md/);
    const start = await writer.getPrompt({ name: "start_project", arguments: { name: "Plant Care" } });
    assert.match((start.messages[0]!.content as { text: string }).text, /progetti\/plant-care\.md/);
    const tidy = await writer.getPrompt({ name: "tidy_memory" });
    assert.match((tidy.messages[0]!.content as { text: string }).text, /"Needs care" list[\s\S]*under archivio\/ with memory_write/);

    const reader = await connect(READ);
    assert.doesNotMatch((await call(reader, "memory_context")).text, /Write for the next reader/);
    const { resources } = await reader.listResources();
    assert.ok(resources.some((r) => r.uri === "memory://notes/progetti/string-tuner.md" && r.title === "String Tuner"));
    const note = await reader.readResource({ uri: "memory://notes/progetti/string-tuner.md" });
    assert.match((note.contents[0] as { text: string }).text, /^# String Tuner/);
  });
});

describe("what the owner lets a connection do", () => {
  const owned: AuthProps = { ...props, connectionId: "c1" };
  const setAccess = (access: object) => kv.put("connection-access:v1:c1", JSON.stringify(access));
  const toolNames = async (client: Client) => (await client.listTools()).tools.map((t) => t.name).sort();

  it("lets a propose-only connection write proposals and nothing else", async () => {
    await setAccess({ mode: "propose", folders: null });
    const client = await connect(READ_WRITE, owned);
    assert.deepEqual(await toolNames(client), ["memory_append", "memory_context", "memory_history", "memory_read", "memory_search"]);
    assert.match((await call(client, "memory_context")).text, /· propose only[\s\S]*can only propose changes, to any note/);
    const refused = await call(client, "memory_append", { path: "progetti/string-tuner.md", text: "Altro.", reason: "Aggiunge" });
    assert.ok(refused.isError);
    assert.match(refused.text, /can only propose changes/);
    const proposed = await call(client, "memory_append", { path: "proposte.md", text: "- Regola: Usa pnpm", reason: "Propone una regola" });
    assert.equal(proposed.isError, false, proposed.text);
    assert.match(github.text("proposte.md")!, /Usa pnpm/);
  });

  it("keeps a read-only consent read-only whatever is stored, and turns a writer read-only", async () => {
    await setAccess({ mode: "write", folders: null });
    assert.ok(!(await toolNames(await connect(READ, owned))).includes("memory_write"));
    await setAccess({ mode: "read", folders: null });
    assert.deepEqual(await toolNames(await connect(READ_WRITE, owned)), ["memory_context", "memory_history", "memory_read", "memory_search"]);
  });

  it("shows a connection only its folders, plus context.md and the proposals", async () => {
    github.externalEdit("progetti/lavoro/app.md", "# App\n\nLavoro.\n");
    github.externalEdit("diario/2026-12.md", "# Diario\n\nGiornata.\n");
    await setAccess({ mode: "write", folders: ["progetti/lavoro/"] });
    const client = await connect(READ_WRITE, owned);

    const context = (await call(client, "memory_context")).text;
    assert.match(context, /- progetti\/lavoro\/app\.md/);
    assert.doesNotMatch(context, /string-tuner|diario/);
    assert.match(context, /sees only context\.md, proposte\.md and progetti\/lavoro\//);
    assert.match((await call(client, "memory_search", { query: "chitarra" })).text, /No matches/);

    const hidden = await call(client, "memory_read", { path: "progetti/string-tuner.md" });
    assert.ok(hidden.isError);
    assert.doesNotMatch(hidden.text, /Similar files:.*string-tuner/);
    assert.ok((await call(client, "memory_history", { path: "diario/2026-12.md" })).isError);
    const outside = await call(client, "memory_write", { path: "diario/nuovo.md", content: "# Nuovo\n", reason: "Prova" });
    assert.ok(outside.isError);
    assert.match(outside.text, /outside the notes this connection can use/);
    assert.equal(github.text("diario/nuovo.md"), undefined);
    assert.equal((await call(client, "memory_append", { path: "progetti/lavoro/app.md", text: "Altro.", reason: "Aggiunge" })).isError, false);

    const { resources } = await client.listResources();
    assert.deepEqual(resources.map((r) => r.name).sort(), ["context.md", "progetti/lavoro/app.md"]);
    await assert.rejects(client.readResource({ uri: "memory://notes/progetti/string-tuner.md" }));
  });

  it("tells a folder-limited connection only what needs care in its folders", async () => {
    github.externalEdit("progetti/lavoro/app.md", "# App\n\nVedi [il tuner](../string-tuner.md) e [questa](manca.md).\n");
    github.externalEdit("diario/2026-12.md", "# Diario\n\n[Rotto](niente.md)\n");
    await setAccess({ mode: "write", folders: ["progetti/lavoro/"] });
    const care = /## Needs care\n[\s\S]*?\n\n/.exec((await call(await connect(READ_WRITE, owned), "memory_context")).text)?.[0] ?? "";
    assert.match(care, /- progetti\/lavoro\/app\.md links to manca\.md, which doesn't exist\./);
    assert.doesNotMatch(care, /string-tuner|diario|niente/, "a hidden note is neither broken nor reported");
  });
});

describe("when the request can't be answered", () => {
  /** A tool call as it reaches the server, without a client to turn the answer into an exception. */
  async function raw(auth: { props: AuthProps; scope: string[] } = { props, scope: READ }) {
    const request = new Request("https://memory.test/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "memory_context", arguments: {} } }),
    });
    const response = await handleMcp(request, env, auth, { fetch: github.fetch });
    return { status: response.status, body: (await response.json()) as { jsonrpc: string; error: { message: string } } };
  }

  it("says in words that the storage doesn't answer, and never opens more than the owner allowed", async () => {
    const connection = { props: { ...props, connectionId: "conn-1" }, scope: READ_WRITE };
    for (const failing of ["get connection-access", "get settings", "get install"]) {
      kv.failing.clear();
      kv.failing.add(failing);
      if (failing === "get install") env = { OAUTH_KV: kv }; // a wizard installation, read from KV
      const { status, body } = await raw(connection);
      assert.deepEqual([status, body.jsonrpc], [503, "2.0"], failing);
      assert.match(body.error.message, /Cloudflare KV/, failing);
    }
  });

  it("tells a memory not set up yet from another account's connection", async () => {
    const stranger = await raw({ props: { ...props, githubId: "7" }, scope: READ });
    assert.equal(stranger.status, 403);
    assert.match(stranger.body.error.message, /another GitHub account/);
    env = { OAUTH_KV: kv, ALLOWED_GITHUB_USER_ID: "42" };
    const early = await raw();
    assert.notEqual(early.status, 200);
  });

  it("explains GitHub's refusals inside the tool's answer, where the assistant reads them", async () => {
    const client = await connect(READ_WRITE);
    const refusals = [
      [401, /rejected the server's token/],
      [403, /refused to/],
      [404, /found nothing/],
      [429, /rate limit/],
    ] as const;
    for (const [status, text] of refusals) {
      github.failures.push({ call: "PUT /contents/a.md", status });
      const refused = await call(client, "memory_write", { path: "a.md", content: "# A\n", reason: "Try" });
      assert.ok(refused.isError, String(status));
      assert.match(refused.text, text, String(status));
    }
  });
});

describe("notes other programs made", () => {
  it("reads, edits and deletes a note whose name new notes couldn't have", async () => {
    const name = "Idee & bozze (2026).md";
    github.externalEdit(name, "# Idee\n\nUna.\n");
    const client = await connect(READ_WRITE);
    const version = versionOf((await call(client, "memory_read", { path: name })).text);
    assert.ok(version);
    const edited = await call(client, "memory_edit", { path: name, old_text: "Una.", new_text: "Due.", reason: "Corregge" });
    assert.equal(edited.isError, false, edited.text);
    assert.equal(github.text(name), "# Idee\n\nDue.\n");
    const gone = await call(client, "memory_delete", { path: name, version: versionOf((await call(client, "memory_read", { path: name })).text), reason: "Via" });
    assert.equal(gone.isError, false, gone.text);
    assert.equal(github.text(name), undefined);
  });

  it("uses the proposals file that is there when the names don't tell the language, like the web app", async () => {
    github = new FakeGitHub({ "context.md": "# Me\n", "projects/app.md": "# App\n", "proposte.md": "# Proposte\n\n### 2026-12-02 · ChatGPT\n\n- Regola: Usa date ISO\n" });
    const { text } = await call(await connect(READ_WRITE), "memory_context");
    assert.match(text, /proposte\.md/);
    assert.doesNotMatch(text, /proposals\.md/);
  });

  it("finds no project for a name without letters, instead of the first one", async () => {
    const { text } = await call(await connect(READ), "memory_context", { project: "!!!" });
    assert.match(text, /No project note matches it/);
    assert.doesNotMatch(text, /string-tuner\.md \(the project\)/);
  });

  it("shows a folder's changes to a connection limited to it, those that touch several folders once", async () => {
    await saveAccess(kv, "conn-1", { mode: "read", folders: ["progetti/", "diario/"] });
    github.externalCommit({ "progetti/app.md": "# App\n", "diario/oggi.md": "# Oggi\n" }, "Due cartelle");
    github.externalEdit("segreto.md", "# Segreto\n", "Altrove");
    const client = await connect(READ, { ...props, connectionId: "conn-1" });
    const { text } = await call(client, "memory_history");
    assert.equal(text.split("Due cartelle").length, 2, text);
    assert.doesNotMatch(text, /Altrove/);
  });
});
