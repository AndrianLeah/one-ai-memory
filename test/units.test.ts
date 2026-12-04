import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fromBase64, gitBlobSha, toBase64, utf8 } from "../src/bytes.ts";
import { findSecret, MemoryError, normalizePath, normalizePrefix, oneLine } from "../src/guard.ts";
import { fold, queryTerms, searchFiles, statusOf, stripMarkup, summaryOf, titleOf } from "../src/search.ts";
import { parseTar, readTarGz } from "../src/tar.ts";
import { stripJsonc } from "../src/update.ts";
import { buildTar, gzip } from "./helpers.ts";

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
  it("leaves ordinary notes alone", () => {
    assert.equal(findSecret("La password è nel password manager (Bitwarden)."), null);
    assert.equal(findSecret("Usiamo sk-learn per i modelli e la chiave API sta in 1Password."), null);
  });
  it("spots sensitive personal data, verified by checksum", () => {
    assert.equal(findSecret("carta 4111 1111 1111 1111 scade 12/28"), "a payment card number");
    assert.equal(findSecret("carta 4111-1111-1111-1111"), "a payment card number");
    assert.equal(findSecret("IBAN: IT60 X054 2811 1010 0000 0123 456"), "an IBAN");
    assert.equal(findSecret("GB82WEST12345698765432"), "an IBAN");
    assert.equal(findSecret("CF RSSMRA85T10A562S"), "an Italian tax code (codice fiscale)");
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
});

describe("tar", () => {
  it("reads regular files, long pax paths and UTF-8 names from a gzip tarball", async () => {
    const long = `cartella/${"sottocartella-molto-lunga/".repeat(5)}città.md`;
    const tar = buildTar(
      [
        { path: "root/a.md", bytes: utf8("A") },
        { path: `root/${long}`, bytes: utf8("lungo") },
        { path: "root/empty.md", bytes: new Uint8Array() },
      ],
      "commit-id",
    );
    const entries = await readTarGz(new Blob([await gzip(tar)]).stream());
    assert.deepEqual(
      entries.map((e) => [e.path, new TextDecoder().decode(e.bytes)]),
      [
        ["root/a.md", "A"],
        [`root/${long}`, "lungo"],
        ["root/empty.md", ""],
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
