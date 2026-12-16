/**
 * Translations: every language keeps the keys and {placeholders} of the original texts,
 * and every language with files is registered, in the interface and on the server.
 */

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { MESSAGES } from "../src/i18n.ts";
import { MEMORY_LANGS } from "../src/layouts.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WEB = join(ROOT, "web", "src", "i18n", "messages");
const SERVER = join(ROOT, "src", "messages");
const AREAS = ["app", "setup", "connect"] as const;
/** The languages this repository ships, translated in full (a contributor's may start partial). */
const SHIPPED = ["en", "de", "es", "fr", "ja", "ko", "pt", "zh"];

type Dictionary = Record<string, string>;

const placeholders = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]!).sort();

/** The one dictionary a messages file exports. */
async function load(path: string): Promise<Dictionary> {
  const values = Object.values(await import(pathToFileURL(path).href));
  assert.equal(values.length, 1, `${path} exports one dictionary`);
  return values[0] as Dictionary;
}

/**
 * Only the original's keys (a partial translation falls back to English), no empty text, the same
 * {placeholders}; a singular may leave its count out ("One note").
 */
function compare(name: string, original: Dictionary, translated: Dictionary, complete: boolean): void {
  const unknown = Object.keys(translated).filter((key) => !(key in original));
  assert.deepEqual(unknown, [], `${name}: keys the original doesn't have`);
  if (complete) assert.deepEqual(Object.keys(original).filter((key) => !(key in translated)), [], `${name}: missing keys`);
  for (const [key, text] of Object.entries(translated)) {
    const source = original[key]!;
    assert.ok(typeof text === "string" && text.trim() !== "", `${name}: "${key}" is empty`);
    const wanted = placeholders(source);
    const found = placeholders(text);
    if (key.endsWith(".one")) assert.ok(found.every((p) => wanted.includes(p)), `${name}: "${key}" has {${found.join("}, {")}}`);
    else assert.deepEqual(found, wanted, `${name}: "${key}" placeholders`);
  }
}

const webCodes = [...new Set(readdirSync(WEB).map((file) => /^\w+\.(\w+)\.ts$/.exec(file)?.[1]).filter((code) => code && code !== "it"))] as string[];
const serverCodes = existsSync(SERVER) ? readdirSync(SERVER).map((file) => /^(\w+)\.ts$/.exec(file)?.[1]).filter((code): code is string => !!code) : [];

describe("translations keep the keys and placeholders", () => {
  for (const code of webCodes) {
    it(`interface: ${code}`, async () => {
      for (const area of AREAS) {
        const file = join(WEB, `${area}.${code}.ts`);
        assert.ok(existsSync(file), `${area}.${code}.ts is missing`);
        // The languages shipped with the app are complete; a contributor's may be partial.
        compare(`${area}.${code}`, await load(join(WEB, `${area}.it.ts`)), await load(file), SHIPPED.includes(code));
      }
    });
  }
  for (const code of serverCodes) {
    it(`server: ${code}`, async () => {
      compare(`src/messages/${code}`, MESSAGES.en, await load(join(SERVER, `${code}.ts`)), true);
    });
  }
});

describe("every translated language is registered", () => {
  it("in the interface's language list", () => {
    const index = readFileSync(join(ROOT, "web", "src", "i18n", "index.ts"), "utf8");
    const listed = [...index.matchAll(/\{ code: "(\w+)", name: /g)].map((match) => match[1]!);
    assert.deepEqual([...listed].sort(), ["it", ...webCodes].sort());
  });

  it("on the server and for the memory, with the interface's languages", () => {
    assert.deepEqual([...Object.keys(MESSAGES)].sort(), ["en", "it", ...serverCodes].sort());
    assert.deepEqual([...MEMORY_LANGS].sort(), ["it", ...webCodes].sort());
    assert.deepEqual(["en", ...serverCodes].sort(), [...webCodes].sort());
  });
});

describe("short texts fit their place", () => {
  // The owner's round badge (28 px) holds "GPT" at most: three narrow letters, or one wide character.
  it("the owner's badge", async () => {
    for (const code of ["it", ...webCodes]) {
      const initials = (await load(join(WEB, `app.${code}.ts`)))["app.assistant.youInitials"];
      if (initials === undefined) continue;
      const wide = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(initials);
      assert.ok([...initials].length <= (wide ? 1 : 3), `app.${code}.ts: "${initials}" is too long for the badge`);
    }
  });
});
