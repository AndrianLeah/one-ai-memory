/** The interface's texts: placeholders, plurals by each language's rules, and which texts need them. */

import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { after, describe, it } from "node:test";
import { addTexts, getLang, hasTexts, onLanguage, showIn, t, textIn, tn } from "../web/src/i18n/translate.ts";

const MESSAGES = new URL("../web/src/i18n/messages/", import.meta.url);

/** Every language's texts, as the interface loads them. */
const TEXTS = new Map<string, Record<string, string>>();
for (const file of readdirSync(MESSAGES)) {
  const lang = file.split(".")[1]!;
  TEXTS.set(lang, Object.assign(TEXTS.get(lang) ?? {}, ...Object.values(await import(new URL(file, MESSAGES).href))));
}

after(() => showIn("en"));

describe("texts", () => {
  it("fills the placeholders it has a value for", () => {
    showIn("en");
    assert.equal(t("app.error.status", { status: 502 }), "Error 502. Try again shortly.");
    assert.equal(t("app.error.status"), "Error {status}. Try again shortly.");
  });

  it("falls back to English for a language that is not loaded, or lacks a text", () => {
    assert.equal(textIn("pt", "app.ui.retry"), "Try again");
    addTexts("pt", { "app.ui.loading": "Carregando" });
    assert.equal(hasTexts("pt"), true);
    assert.equal(textIn("pt", "app.ui.loading"), "Carregando");
    assert.equal(textIn("pt", "app.ui.retry"), "Try again");
  });

  it("tells the components when the language changes", () => {
    let told = 0;
    const leave = onLanguage(() => told++);
    showIn("it");
    assert.equal(getLang(), "it");
    showIn("it");
    assert.equal(told, 1);
    leave();
    showIn("en");
    assert.equal(told, 1);
  });
});

describe("plurals", () => {
  it("follow the rules of the language", () => {
    for (const lang of ["fr", "ja"] as const) addTexts(lang, TEXTS.get(lang)!);
    showIn("en");
    assert.equal(tn("app.library.notes", 1), "1 note");
    assert.equal(tn("app.library.notes", 0), "0 notes");
    showIn("fr");
    assert.equal(tn("app.library.notes", 0), "0 note", "French counts nothing in the singular");
    showIn("ja");
    assert.equal(tn("app.library.notes", 1), TEXTS.get("ja")!["app.library.notes.other"]!.replace("{n}", "1"));
  });

  it("say one step, not 1 steps", () => {
    showIn("en");
    assert.equal(tn("app.brief.more", 1), "and 1 more below");
    showIn("it");
    assert.equal(tn("app.brief.next", 1), "Prossimi passi · 1 aperto");
    assert.equal(tn("app.brief.next", 4), "Prossimi passi · 4 aperti");
    assert.equal(tn("app.brief.more", 1), "e 1 altro più sotto");
  });

  it("exist for every text that counts something, but where the number is not about the words around it", () => {
    const EXCEPTIONS = [
      "app.proposals.similar",
      "app.proposals.changeInstead",
      "app.health.indexFull",
      "app.settings.semantic.ready",
      "app.connections.rulesRead",
      "app.connections.savedIn",
      "app.connections.proposedIn",
      "app.connections.skippedRules",
      "setup.eyebrow",
    ];
    const counting = (key: string, text: string) => /\{(?:n|count)\}/.test(text) && !/\.(?:one|other)$/.test(key) && !EXCEPTIONS.includes(key);
    const missing = Object.entries(TEXTS.get("it")!).filter(([key, text]) => counting(key, text));
    assert.deepEqual(missing.map(([key]) => key), []);
    for (const [lang, texts] of TEXTS) {
      for (const key of Object.keys(texts).filter((k) => k.endsWith(".one"))) {
        assert.ok(key.replace(/one$/, "other") in texts, `${lang}: ${key} has its plural`);
      }
    }
  });
});
