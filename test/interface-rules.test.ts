/** What the interface's code may not do again: each rule here is a kind of bug it had. */

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { LAYOUTS, MEMORY_LANGS } from "../src/layouts.ts";

const ROOT = new URL("../web/src/", import.meta.url);

/** A file's code: its comments may name anything. */
const withoutComments = (text: string) => text.replace(/(^|[\s{(,])\/\*[\s\S]*?\*\//g, "$1").replace(/(^|\s)\/\/.*$/gm, "$1");

const FILES = readdirSync(ROOT, { recursive: true, encoding: "utf8" })
  .map((name) => name.replaceAll("\\", "/"))
  .filter((name) => /\.tsx?$/.test(name) && !name.startsWith("i18n/messages/"))
  .map((name) => ({ name, code: withoutComments(readFileSync(new URL(name, ROOT), "utf8")) }));

/** Every place a pattern is in, as "file: the line". */
function places(pattern: RegExp, allowed: (name: string) => boolean = () => false): string[] {
  return FILES.filter(({ name }) => !allowed(name)).flatMap(({ name, code }) =>
    code.split(/\r?\n/).flatMap((line) => (pattern.test(line) ? [`${name}: ${line.trim()}`] : [])),
  );
}

describe("the interface's code", () => {
  it("is read by these checks", () => {
    assert.ok(FILES.length > 30, `${FILES.length} files`);
    assert.equal(withoutComments('a("./x/*.ts"); // When\n/** Why */ b("https://x"); /* c */'), 'a("./x/*.ts"); \n b("https://x"); ');
  });

  it("cuts a note into lines with splitLines (src/text.ts): notes can have Windows line endings", () => {
    assert.deepEqual(places(/\.split\(\s*(?:(["'`])\\n\1|\/\\n\/)/), []);
  });

  it("has no word of a memory's language: headings and labels come from src/vocabulary.ts, in all nine", () => {
    const wordsOf = (lang: (typeof MEMORY_LANGS)[number]) => {
      const { headings, labels } = LAYOUTS[lang];
      return [...Object.values(headings), ...Object.values(labels)].flat();
    };
    const pattern = (words: string[], flags: string, before = "(?<![\\p{L}\\p{N}_$])") =>
      new RegExp(`${before}(?:${[...new Set(words)].map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![\\p{L}\\p{N}_$])`, `u${flags}`);
    // English words are also names in the code ("status", Rule): those only as a text or a pattern begins with them.
    const english = wordsOf("en");
    const others = MEMORY_LANGS.flatMap(wordsOf).filter((word) => !english.includes(word));
    assert.ok(others.length > 50);
    assert.deepEqual(places(pattern(others, "i")), []);
    assert.deepEqual(places(pattern(english, "", "(?<=[\"'`/|(]|#\\s|\\\\b)")), []);
  });

  it("has no component that needs a page: what they share is a component or a module", () => {
    assert.deepEqual(places(/from "[^"]*pages\//, (name) => name === "app.tsx"), []);
  });

  it("asks the server through web/src/api/ only: types, language, sign-out and conflicts are handled there", () => {
    assert.deepEqual(places(/(?<![\w.])(?:window\.|globalThis\.)?fetch\(|XMLHttpRequest|sendBeacon/, (name) => name.startsWith("api/")), []);
  });

  it("opens other sites with NewTabLink, which says so to screen readers", () => {
    assert.deepEqual(places(/_blank/, (name) => name === "components/ui.tsx"), []);
  });

  it("copies through useCopy, which says when the browser refuses", () => {
    assert.deepEqual(places(/navigator\.clipboard/, (name) => name === "hooks.ts"), []);
  });

  it("asks pressed() (keys.ts) for Enter and Escape: while a word is being composed they are not for the page", () => {
    // The setup's own rules: Enter in their field never sends the form, composed or not.
    assert.deepEqual(places(/\.key === "(?:Enter|Escape)"/, (name) => name === "pages/setup/rule-list.tsx"), []);
  });
});
