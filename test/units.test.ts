import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fromBase64, gitBlobSha, toBase64, utf8 } from "../src/bytes.ts";
import { MemoryError } from "../src/errors.ts";
import { findSecret, normalizePath, normalizePrefix } from "../src/guard.ts";
import { healthOf, importLines } from "../src/health.ts";
import { remembered } from "../src/memo.ts";
import { queryTerms, searchFiles, statusOf, summaryOf, titleOf } from "../src/search.ts";
import { parseTar, readTarGz } from "../src/tar.ts";
import { calledTools } from "../src/mcp.ts";
import { fold, oneLine, stripMarkup } from "../src/text.ts";
import { stripJsonc } from "../src/update/wrangler.ts";
import { chatsOver, nextUsage, readUsage, recordUse, type Usage } from "../src/usage.ts";
import { agentsMd, CLIENTS, clientById, GROUPS, isClientId, onboardMessage, placesOf, type Translate } from "../web/src/clients.ts";
import { connectEn } from "../web/src/i18n/messages/connect.en.ts";
import { buildTar, FakeKV, gzip } from "./helpers.ts";

/** Every language of "Connect an assistant", as its file says it. */
const connectLanguages = await Promise.all(
  readdirSync(new URL("../web/src/i18n/messages/", import.meta.url))
    .filter((file) => file.startsWith("connect."))
    .map(async (file) => [file.split(".")[1]!, Object.values(await import(`../web/src/i18n/messages/${file}`))[0] as Record<string, string>] as const),
);

describe("bytes", () => {
  it("computes git blob ids like git does", async () => {
    assert.equal(await gitBlobSha(utf8("")), "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391");
    assert.equal(await gitBlobSha(utf8("hello\n")), "ce013625030ba8dba906f756967f9e9ca394464a");
  });
  it("round-trips base64 for non-ASCII text", () => {
    const text = "perché è così — 🧠";
    assert.equal(new TextDecoder().decode(fromBase64(toBase64(utf8(text)))), text);
  });
});

describe("normalizePath", () => {
  it("accepts and normalizes valid paths", () => {
    assert.equal(normalizePath("progetti/string-tuner"), "progetti/string-tuner.md");
    assert.equal(normalizePath("/context.md"), "context.md");
    assert.equal(normalizePath("persone/Città (note).md"), "persone/Città (note).md");
  });
  it("rejects traversal, hidden files, odd characters and other file types", () => {
    for (const bad of ["../x.md", "a/../b.md", ".github/workflow.md", "a//b.md", "a\\b.md", "x.json", "a/b?.md", ""]) {
      assert.throws(() => normalizePath(bad), MemoryError, bad);
    }
  });
  it("normalizes folder filters", () => {
    assert.equal(normalizePrefix(" progetti/ "), "progetti/");
    assert.equal(normalizePrefix(undefined), "");
    assert.throws(() => normalizePrefix("../x"), MemoryError);
  });
});

describe("findSecret", () => {
  it("spots common credentials", () => {
    assert.equal(findSecret("token ghp_abcdefghijklmnopqrstuvwxyz0123456789"), "a GitHub token");
    assert.equal(findSecret("key: sk-ant-api03-abcdefghijklmnopqrstuvwx"), "an OpenAI/Anthropic-style API key");
    assert.equal(findSecret("AKIAABCDEFGHIJKLMNOP"), "an AWS access key");
    assert.equal(findSecret("-----BEGIN OPENSSH PRIVATE KEY-----"), "a private key");
    assert.equal(findSecret("password: hunter22x"), "a password");
  });

  it("spots a One AI Memory token, not its prefix alone", () => {
    assert.equal(findSecret(`export ONE_AI_MEMORY_TOKEN=oam_${"Ab3-_".repeat(9)}`), "a One AI Memory token");
    assert.equal(findSecret("Tokens start with the oam_ prefix."), null);
  });
  it("leaves ordinary notes alone", () => {
    assert.equal(findSecret("La password è nel password manager (Bitwarden)."), null);
    assert.equal(findSecret("Usiamo sk-learn per i modelli e la chiave API sta in 1Password."), null);
  });
  it("spots them in languages written without spaces, and in compound words", () => {
    for (const text of ["제 카드 번호는 4111 1111 1111 1111입니다", "カード番号は4111 1111 1111 1111です", "卡号4111111111111111"]) {
      assert.equal(findSecret(text), "a payment card number", text);
    }
    for (const text of ["路由器密码：admin1234", "Wi-Fiのパスワード：hunter2xyz", "와이파이비밀번호: hunter2xyz", "Datenbankpasswort: hunter2xyz", "mypassword=hunter2xyz"]) {
      assert.equal(findSecret(text), "a password", text);
    }
    for (const text of ["Resenha: filme2024 muito bom", "cpwd: hunter2xyz", "1Password: cassaforte2 di famiglia"]) assert.equal(findSecret(text), null, text);
  });
  it("reads a long line of capitals and digits in one pass", () => {
    const started = performance.now();
    assert.equal(findSecret(`AB12 ${"3F4C 00FF ".repeat(19_000)}`), null);
    assert.ok(performance.now() - started < 1_500, "every start of a possible IBAN must not read the whole line");
  });
  it("spots sensitive personal data, verified by checksum", () => {
    assert.equal(findSecret("carta 4111 1111 1111 1111 scade 12/28"), "a payment card number");
    assert.equal(findSecret("carta 4111-1111-1111-1111"), "a payment card number");
    assert.equal(findSecret("IBAN: IT60 X054 2811 1010 0000 0123 456"), "an IBAN");
    assert.equal(findSecret("GB82WEST12345698765432"), "an IBAN");
    assert.equal(findSecret("CF RSSMRA85T10A562S"), "an Italian tax code (codice fiscale)");
  });
  it("spots them followed by what usually comes next", () => {
    assert.equal(findSecret("4111 1111 1111 1111 12/28 123"), "a payment card number");
    assert.equal(findSecret("4111 1111 1111 1111 123"), "a payment card number");
    assert.equal(findSecret("card 5555555555554444 737"), "a payment card number");
    assert.equal(findSecret("2223 0031 2200 3222"), "a payment card number", "a Mastercard of the 2 series");
    assert.equal(findSecret("3782 822463 10005"), "a payment card number", "an American Express");
    assert.equal(findSecret("IBAN IT60X0542811101000000123456 BIC UNCRITMM"), "an IBAN");
    assert.equal(findSecret("IBAN IT60 X054 2811 1010 0000 0123 456 UNCRITMM"), "an IBAN");
  });
  it("tells a password from where it is kept", () => {
    for (const text of ["DB_PASSWORD=hunter2xyz", "**Password:** hunter2xyz", "| Password | hunter2xyz |", 'password = "hunter2xyz"', "Password：hunter2xyz"]) {
      assert.equal(findSecret(text), "a password", text);
    }
    for (const text of ["Password: 1Password", "Password: in 1Password", "pwd: /home/andrian2", "pwd: C:/Users/me2", "Password: TODO", "The password policy: 12characters"]) {
      assert.equal(findSecret(text), null, text);
    }
  });
  it("does not flag look-alikes that fail the checksum", () => {
    assert.equal(findSecret("ordine 4111 1111 1111 1112"), null); // Luhn fails
    assert.equal(findSecret("IT60X0542811101000000123457"), null); // IBAN check digits fail
    assert.equal(findSecret("RSSMRA85T10A562T"), null); // wrong check character
    assert.equal(findSecret("build 1234567890123, commit 3f2a9c1, porta 8787, tel. 333 1234567"), null);
    assert.equal(findSecret("ab12 the quick brown fox jumps over the lazy dog"), null);
  });
});

describe("oneLine", () => {
  it("strips control characters and newlines, and truncates", () => {
    assert.equal(oneLine("a\nb\u0000c\u202e d", 50), "a b c d");
    assert.equal(oneLine("x".repeat(10), 5), "xxxx…");
  });
});

describe("search", () => {
  const files = new Map([
    ["progetti/string-tuner.md", "# String Tuner\n\nAccordatore per chitarra.\nPerché: serve precisione."],
    ["progetti/plant-care.md", "# Plant Care\n\nApp per le piante.\nNessuna chitarra qui."],
    ["context.md", "# Andrian\n\nPreferisce risposte in italiano."],
  ]);
  it("folds accents and case", () => {
    assert.equal(fold("Perché È"), "perche e");
    assert.deepEqual(queryTerms("Perché, il TUNER!"), ["tuner"]);
  });
  it("leaves out words that say nothing, unless they are all there is", () => {
    assert.deepEqual(queryTerms("in che lingua devo rispondere?"), ["lingua", "devo", "rispondere"]);
    assert.deepEqual(queryTerms("what is the status of the tuner"), ["status", "tuner"]);
    assert.deepEqual(queryTerms("the who"), ["the", "who"]);
    assert.deepEqual(queryTerms("새 집 a"), ["새", "집"], "one syllable or character is a word where a letter is not");
    // "per" and "le" no longer make the plants' note match a question about the tuner.
    assert.deepEqual(searchFiles(files, "precisione per le chitarre?").map((h) => h.path), ["progetti/string-tuner.md"]);
  });
  it("ranks files matching all terms and the path first", () => {
    const hits = searchFiles(files, "chitarra tuner");
    assert.equal(hits[0]?.path, "progetti/string-tuner.md");
    assert.equal(hits.length, 2);
    assert.match(hits[0]!.snippet, /chitarra/i);
  });
  it("filters by folder and needs a real word", () => {
    assert.equal(searchFiles(files, "italiano", { prefix: "progetti/" }).length, 0);
    assert.throws(() => searchFiles(files, "?!"), MemoryError);
  });
  it("finds titles", () => {
    assert.equal(titleOf("\n\n## Stato\ntesto"), "Stato");
    assert.equal(titleOf("prima riga\nseconda"), "prima riga");
  });
  it("gives each hit its snippet when read, in JSON too", () => {
    const hits = searchFiles(files, "chitarra");
    assert.equal(hits.length, 2);
    assert.match(hits[1]!.snippet, /chitarra/i);
    assert.equal(hits[1]!.snippet, hits[1]!.snippet);
    assert.match(JSON.stringify(hits[0]), /"snippet":"[^"]*chitarra/i);
  });
});

describe("remembered", () => {
  it("works a text out once, and forgets the oldest texts past its size", () => {
    const calls: string[] = [];
    const length = remembered((text: string) => {
      calls.push(text);
      return text.length;
    }, 10);
    assert.equal(length("abcd"), 4);
    assert.equal(length("abcd"), 4);
    assert.deepEqual(calls, ["abcd"]);
    length("efghij"); // 10 characters held: both stay
    length("k"); // 11: "abcd" goes
    length("abcd");
    assert.deepEqual(calls, ["abcd", "efghij", "k", "abcd"]);
  });
  it("remembers null answers too", () => {
    let calls = 0;
    const none = remembered((): string | null => (calls++, null));
    assert.equal(none("x"), null);
    assert.equal(none("x"), null);
    assert.equal(calls, 1);
  });
});

describe("tar", () => {
  it("reads regular files, long pax paths and UTF-8 names from a gzip tarball", async () => {
    const long = `cartella/${"sottocartella-molto-lunga/".repeat(5)}città.md`;
    const tar = buildTar(
      [
        { path: "root/a.md", bytes: utf8("A") },
        { path: `root/${long}`, bytes: utf8("lungo") },
        { path: "root/empty.md", bytes: new Uint8Array() },
        { path: "root/folder/", bytes: new Uint8Array(), type: "5" },
        { path: "root/link.md", bytes: new Uint8Array(), type: "2" },
      ],
      "commit-id",
    );
    const entries = await readTarGz(new Blob([await gzip(tar)]).stream());
    assert.deepEqual(
      entries.map((e) => [e.path, new TextDecoder().decode(e.bytes), e.link]),
      [
        ["root/a.md", "A", false],
        [`root/${long}`, "lungo", false],
        ["root/empty.md", "", false],
        ["root/link.md", "", true],
      ],
    );
  });
  it("rejects a truncated archive", () => {
    const tar = buildTar([{ path: "a.md", bytes: utf8("x".repeat(2000)) }]);
    assert.throws(() => parseTar(tar.subarray(0, 1024)), /Truncated/);
  });
});

describe("note summaries and statuses", () => {
  it("drop emphasis and code marks but keep underscores inside words", () => {
    assert.equal(stripMarkup("Use `memory_append` for _logs_ and **notes**, not snake_case __bold__."), "Use memory_append for logs and notes, not snake_case bold.");
    assert.equal(summaryOf("# Lessons\n\nAdded with memory_append; each one is *short*.\n"), "Added with memory_append; each one is short.");
    assert.equal(statusOf("# P\n\n## Status\n\n- 2026-12-04: the `npm_config` fix is in\n"), "the npm_config fix is in");
  });
});

describe("what needs care in a memory", () => {
  const issues = (content: string) =>
    healthOf({ "projects/a.md": { content }, "projects/b.md": { content: "# B\n\nA project." } }, {}, { context: 30_000, index: 400 }).map((issue) => issue.kind);

  it("counts a summary that starts with bold words", () => {
    assert.equal(summaryOf("# Budget\n\n**Budget app** for the family.\n"), "Budget app for the family.");
    assert.equal(summaryOf("# Budget\n\n* an item\n"), null);
    assert.equal(summaryOf("# Budget\n\n---\n\nThe family's money.\n"), "The family's money.", "a horizontal rule says nothing");
    assert.equal(statusOf("# P\n\n## Status\n\n***\n\nIn use.\n"), "In use.");
    assert.deepEqual(issues("# A\n\n**Budget app** for the family.\n"), []);
  });

  it("does not follow links written as code", () => {
    assert.deepEqual(issues("# A\n\nLinks look like `[Name](projects/name.md)`.\n\n```md\n[Other](projects/other.md)\n```\n\nSee [B](projects/b.md).\n"), []);
    assert.deepEqual(issues("# A\n\nSee [C](projects/c.md).\n"), ["brokenLink"]);
  });
});

describe("memories pasted from another assistant", () => {
  it("takes short ones of languages written with few characters", () => {
    assert.deepEqual(importLines("- 我叫小明\n- 住在东京\n- 猫が好き\n- 비건이에요\n- ok\n").lines, ["我叫小明", "住在东京", "猫が好き", "비건이에요"]);
  });

  it("says how many lines it left out", () => {
    const pasted = [...Array.from({ length: 12 }, (_, i) => `- Memory number ${i}`), "- ok", `- ${"long ".repeat(200)}`].join("\n");
    const { lines, skipped } = importLines(pasted, 10);
    assert.equal(lines.length, 10);
    assert.equal(skipped, 4, "two over the limit, one too short, one too long");
  });

  it("goes on after a line of code with its own closing marks", () => {
    assert.deepEqual(importLines("```npm install```\n- Prefers pnpm to npm\n").lines.at(-1), "Prefers pnpm to npm");
  });
});

describe("the local demo's configuration", () => {
  it("matches the project's wrangler.jsonc, without Workers AI", () => {
    const read = (path: string) => JSON.parse(stripJsonc(readFileSync(new URL(path, import.meta.url), "utf8"))) as Record<string, any>;
    const project = read("../wrangler.jsonc");
    const local = read("./smoke/wrangler.jsonc");
    assert.equal(local.compatibility_date, project.compatibility_date);
    assert.deepEqual(local.compatibility_flags, project.compatibility_flags);
    assert.deepEqual({ ...local.assets, directory: "" }, { ...project.assets, directory: "" });
    assert.deepEqual([project.ai, local.ai], [{ binding: "AI" }, undefined]);
  });
});

describe("connection usage and chats", () => {
  const t0 = Date.parse("2026-12-08T10:00:00Z");
  const min = 60_000;
  const day = "2026-12-08";

  it("writes at most once per 10-minute period, and counts no chat without tool calls", () => {
    const first = nextUsage(null, {}, t0)!;
    assert.deepEqual([first.days, first.chats], [{ [day]: 1 }, undefined]);
    assert.equal(nextUsage(first, {}, t0 + 5 * min), null);
    assert.equal(nextUsage(first, {}, t0 + 10 * min)!.days[day], 2);
  });

  it("counts a chat, whether it loaded the memory first, and whether it saved, once each", () => {
    let usage = nextUsage(null, { tools: ["memory_context"] }, t0)!;
    assert.deepEqual(usage.chats, { [day]: { chats: 1, loaded: 1, first: 1, saved: 0 } });
    assert.equal(usage.lastLoaded, new Date(t0).toISOString());
    assert.equal(nextUsage(usage, { tools: ["memory_context"] }, t0 + min), null);
    usage = nextUsage(usage, { tools: ["memory_write"], saved: true }, t0 + 2 * min)!;
    assert.deepEqual(usage.chats, { [day]: { chats: 1, loaded: 1, first: 1, saved: 1 } });
    assert.equal(nextUsage(usage, { tools: ["memory_append"], saved: true }, t0 + 3 * min), null);
    // A write that the memory refused saves nothing.
    assert.equal(nextUsage(nextUsage(null, { tools: ["memory_write"] }, t0)!, { tools: ["memory_write"], saved: false }, t0 + min), null);
  });

  it("starts a new chat after half an hour without tool calls, whatever else came in between", () => {
    let usage = nextUsage(null, { tools: ["memory_search"] }, t0)!;
    assert.deepEqual(usage.chats![day], { chats: 1, loaded: 0, first: 0, saved: 0 });
    usage = nextUsage(usage, { tools: ["memory_read"] }, t0 + 15 * min)!; // the chat goes on
    usage = nextUsage(usage, { tools: ["memory_context"] }, t0 + 40 * min)!;
    assert.deepEqual(usage.chats![day], { chats: 1, loaded: 1, first: 0, saved: 0 });
    usage = nextUsage(usage, {}, t0 + 60 * min)!; // a tools/list is no tool call
    usage = nextUsage(usage, { tools: ["memory_context", "memory_search"] }, t0 + 75 * min)!;
    assert.deepEqual(usage.chats![day], { chats: 2, loaded: 2, first: 1, saved: 0 });
  });

  it("goes on with a chat that read the rules in the last 12 hours, however long the pause", () => {
    const hour = 60 * min;
    let usage = nextUsage(null, { tools: ["memory_context"] }, t0)!;
    usage = nextUsage(usage, { tools: ["memory_edit"], saved: true }, t0 + 3 * hour)!; // an afternoon's work, saved at the end
    usage = nextUsage(usage, { tools: ["memory_read"] }, t0 + 12 * hour)!;
    assert.deepEqual(usage.chats, { [day]: { chats: 1, loaded: 1, first: 1, saved: 1 } });
    // Past that, a chat that doesn't read them is one that skipped them.
    usage = nextUsage(usage, { tools: ["memory_read"] }, t0 + 12.5 * hour + min)!;
    assert.deepEqual(usage.chats, { [day]: { chats: 2, loaded: 1, first: 1, saved: 1 } });
  });

  it("counts the 12 hours from the last reading, also one in the middle of a chat", () => {
    const hour = 60 * min;
    let usage = nextUsage(null, { tools: ["memory_context"] }, t0)!;
    for (let at = 20; at <= 300; at += 20) usage = nextUsage(usage, { tools: ["memory_read"] }, t0 + at * min)!;
    usage = nextUsage(usage, { tools: ["memory_context"] }, t0 + 5 * hour + 15 * min)!;
    assert.equal(usage.lastLoaded, new Date(t0 + 5 * hour + 15 * min).toISOString());
    usage = nextUsage(usage, { tools: ["memory_edit"], saved: true }, t0 + 13 * hour)!;
    assert.deepEqual(usage.chats, { [day]: { chats: 1, loaded: 1, first: 1, saved: 1 } });
  });

  it("starts the chats of an older version again, and keeps the rest", async () => {
    const kv = new FakeKV();
    const iso = (time: number) => new Date(time).toISOString();
    const old = { last: iso(t0), days: { [day]: 4 }, chat: { start: iso(t0), last: iso(t0), loaded: true, saved: false }, chats: { [day]: { chats: 9, loaded: 5, first: 2, saved: 7 } }, lastLoaded: iso(t0 - 60 * min) };
    await kv.put("usage:v1:conn", JSON.stringify(old));
    const read = (await readUsage(kv, "conn"))!;
    assert.deepEqual([read.last, read.days, read.lastLoaded, read.chats], [old.last, old.days, old.lastLoaded, undefined]);
    // The chat in progress had read the rules: it is no skip, though its reading was counted before.
    await recordUse(kv, "conn", { tools: ["memory_edit"], saved: true }, t0 + 60 * min);
    assert.deepEqual((await readUsage(kv, "conn"))!.chats, { [day]: { chats: 1, loaded: 1, first: 0, saved: 1 } });
    await recordUse(kv, "conn", { tools: ["memory_context"] }, t0 + 120 * min);
    assert.deepEqual((await readUsage(kv, "conn"))!.chats, { [day]: { chats: 2, loaded: 2, first: 1, saved: 1 } });
  });

  it("keeps 30 days, and adds up the last ones", () => {
    const counts = (n: number) => ({ chats: n, loaded: n, first: 0, saved: 0 });
    const old: Usage = { last: "2026-11-01T10:00:00.000Z", days: { "2026-11-01": 3 }, chats: { "2026-11-01": counts(3), "2026-11-20": counts(2) } };
    const usage = nextUsage(old, { tools: ["memory_context"] }, t0)!;
    assert.deepEqual(Object.keys(usage.chats!), ["2026-11-20", day]);
    assert.deepEqual(Object.keys(usage.days), [day]);
    assert.deepEqual(chatsOver(usage.chats, 14, t0), { chats: 1, loaded: 1, first: 1, saved: 0 });
    assert.deepEqual(chatsOver(usage.chats, 30, t0), { chats: 3, loaded: 3, first: 1, saved: 0 });
    assert.deepEqual(chatsOver(undefined, 14, t0), { chats: 0, loaded: 0, first: 0, saved: 0 });
  });

  it("reads which tool a message calls, if it calls one", () => {
    assert.deepEqual(calledTools({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "memory_context", arguments: {} } }), ["memory_context"]);
    assert.deepEqual(calledTools({ jsonrpc: "2.0", id: 1, method: "tools/call" }), []);
    assert.deepEqual(calledTools({ jsonrpc: "2.0", id: 1, method: "tools/list" }), []);
    assert.deepEqual(calledTools({ jsonrpc: "2.0", id: 1, result: {} }), []);
  });
});

describe("the AGENTS.md block for cloud agents", () => {
  /** The interface's t() over one dictionary (the real one needs a browser). */
  const translator = (dictionary: Record<string, string>) =>
    ((key: string, values: Record<string, string | number> = {}) =>
      (dictionary[key] ?? (connectEn as Record<string, string>)[key] ?? key).replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match))) as unknown as Translate;

  for (const [lang, dictionary] of connectLanguages) {
    it(`calls the memory with one curl, in ${lang}`, () => {
      const text = agentsMd("https://m.test/mcp", translator(dictionary));
      assert.doesNotMatch(text, /connect\.cloud\./, "every text is translated");
      assert.match(text, /ONE_AI_MEMORY_TOKEN/);
      assert.match(text, /curl -sS https:\/\/m\.test\/mcp \\\n/);
      assert.match(text, /-H "Authorization: Bearer \$ONE_AI_MEMORY_TOKEN"/);
      assert.match(text, /-H "Content-Type: application\/json"/);
      assert.match(text, /-H "Accept: application\/json, text\/event-stream"/);
      assert.match(text, /--data-binary @- <<'JSON'\n/);
      const lines = text.split("\n");
      assert.equal(lines.at(-1), "JSON");
      const call = JSON.parse(lines.at(-2)!);
      assert.deepEqual([call.method, call.params.name, call.params.arguments], ["tools/call", "memory_context", {}]);
    });

    it(`leaves the header out where the app's network secret adds it, in ${lang}`, () => {
      const text = agentsMd("https://m.test/mcp", translator(dictionary), false);
      assert.doesNotMatch(text, /Authorization/);
      assert.match(text, /curl -sS https:\/\/m\.test\/mcp \\\n  -H "Content-Type: application\/json" \\\n/);
      assert.equal(text.split("\n").at(-1), "JSON");
    });
  }
});

describe("the guides in Connect an assistant", () => {
  const t = ((key: string, values: Record<string, string | number> = {}) =>
    ((connectEn as Record<string, string>)[key] ?? key).replace(/\{(\w+)\}/g, (match, name: string) =>
      name in values ? String(values[name]) : match,
    )) as unknown as Translate;
  const texts = (value: string | { text: string } | undefined) => (typeof value === "object" ? value.text : (value ?? ""));

  for (const client of CLIENTS) {
    it(`${client.id}: at most four steps, every text translated`, () => {
      const guide = client.guide("https://m.test/mcp", t);
      assert.ok(guide.steps.length >= 1 && guide.steps.length <= 4, `${guide.steps.length} steps`);
      const all = [
        client.name(t),
        ...guide.steps.flatMap((step) => [texts(step.title), texts(step.text), step.action?.label ?? "", ...(step.copy ?? []).map((copy) => copy.shown ?? copy.value)]),
        ...(guide.manual ?? []).flatMap((manual) => [texts(manual.label), texts(manual.after)]),
        ...(guide.note ? [texts(guide.note.lead), ...guide.note.lines.map(texts)] : []),
      ];
      for (const text of all) assert.doesNotMatch(text, /connect\./, `untranslated: ${text}`);
      // A token is created in the guide that uses it, and shown only in the step after.
      assert.equal(guide.steps.some((step) => step.token), guide.check === "token");
      assert.equal(guide.steps.some((step) => step.uses), guide.check === "token");
    });
  }

  it("ends every guide for an app on your computer or the web with the message for a new chat", () => {
    const message = onboardMessage(t);
    assert.match(message, /memory_context/);
    assert.ok(message.includes((connectEn as Record<string, string>)["connect.prefs.instruction"]!), "it quotes the line for the instructions");
    for (const client of CLIENTS) {
      const steps = client.guide("https://m.test/mcp", t).steps;
      const last = steps.at(-1)!.copy?.at(-1)?.value;
      const cloud = client.guide("https://m.test/mcp", t).check !== "new";
      assert.equal(last === message, !cloud, client.id);
    }
  });

  it("groups every app under an assistant, with tabs only within one", () => {
    assert.deepEqual(new Set(CLIENTS.map((client) => client.group)), new Set(GROUPS));
    assert.deepEqual(
      placesOf(clientById("codex-cloud")).map((client) => client.id),
      ["chatgpt", "codex", "codex-cloud"],
    );
    assert.deepEqual(placesOf(clientById("cursor")), []);
    // The old address for cloud agents still opens a guide.
    assert.ok(isClientId("cloud"));
  });
});
