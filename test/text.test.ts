import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { codeFence, fold, headingOf, isThematicBreak, slug, splitLines, wordsOf } from "../src/text.ts";

const code = (text: string) => {
  const inCode = codeFence();
  return splitLines(text).map((line) => (inCode(line) ? "#" : ".")).join("");
};

describe("text helpers", () => {
  it("folds accents without changing Japanese and Korean letters", () => {
    assert.equal(fold("Perché È già"), "perche e gia");
    assert.equal(fold("Perche\u0301"), "perche", "written with a separate accent, as macOS does");
    assert.notEqual(fold("ガラス"), fold("カラス"), "glass is not crow");
    assert.equal(fold("사과"), "사과", "a syllable stays one character");
    assert.equal(slug("ダッシュボード"), "ダッシュボード");
    assert.equal(slug("Perché no?"), "perche-no");
  });

  it("reads a heading's closing marks only after a space", () => {
    assert.deepEqual(headingOf("### C#"), { depth: 3, title: "C#" });
    assert.deepEqual(headingOf("## Title ##"), { depth: 2, title: "Title" });
    assert.equal(headingOf("#hashtag"), null);
  });
  it("reads a heading up to three spaces in, as the page does: further in it is code", () => {
    assert.deepEqual(headingOf("   ## Title"), { depth: 2, title: "Title" });
    assert.equal(headingOf("    ## Title"), null);
  });

  it("follows code blocks as Markdown does", () => {
    assert.equal(code("a\n```js\nx\n```\nb"), ".###.");
    assert.equal(code("```npm install```\nb"), "..", "code on one line opens nothing");
    assert.equal(code("````md\n```\n````\nb"), "###.", "a longer fence holds a shorter one");
    assert.equal(code("~~~\n```\n~~~\nb"), "###.", "only the same mark closes it");
    assert.equal(code("```\n```js\n```\nb"), "###.", "a closing fence has no language");
  });

  it("follows code blocks in a list, which end with their item at the latest", () => {
    assert.equal(code("- ```sh\n  x\n  ```\n- b"), "###.", "the block opens after the bullet");
    assert.equal(code("1. ```sh\n   x\n   ```\nb"), "###.", "or after the number");
    assert.equal(code("- - ~~~\n    x\n    ~~~\n- b"), "###.", "or after both of a list in a list");
    assert.equal(code("- a\n  ```\n  x\n- b\n# c"), ".##..", "a block nobody closed ends with its item");
    assert.equal(code("- a\n  ```\n  x\n\n  y\n  ```\nb"), ".#####.", "an empty line ends nothing");
    assert.equal(code("- a\n\nb\n\n  ```\nx\n  ```\nc"), "....###.", "the list is over: the block is the note's own");
    assert.equal(code("```\n- ```\nx\n```\nb"), "####.", "inside a block a bullet is code");
  });

  it("tells the lines that only draw a horizontal rule", () => {
    for (const line of ["---", "***", "___", "- - -", "* * *", "  -----  "]) assert.equal(isThematicBreak(line), true, line);
    for (const line of ["--", "- a", "-- -a", "    ---", "**bold**", ""]) assert.equal(isThematicBreak(line), false, line);
  });

  it("finds the words of languages written without spaces", () => {
    assert.deepEqual([...wordsOf("Use pnpm, in the repo")], ["use", "pnpm", "the", "repo"]);
    assert.deepEqual([...wordsOf("設定する")], ["設定", "定す", "する"]);
    assert.ok(wordsOf("猫").has("猫"));
  });
});
