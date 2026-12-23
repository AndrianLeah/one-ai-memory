/** Keys, and what the interface says when a save looks like it holds a secret. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { appEn } from "../web/src/i18n/messages/app.en.ts";
import { addTexts, showIn } from "../web/src/i18n/translate.ts";
import { pressed } from "../web/src/keys.ts";
import { sensitiveName } from "../web/src/sensitive.ts";

describe("a key", () => {
  const enter = { key: "Enter", keyCode: 13 };
  it("acts when it is pressed for itself", () => {
    assert.equal(pressed(enter, "Enter"), true);
    assert.equal(pressed({ ...enter, nativeEvent: { isComposing: false } }, "Enter"), true);
    assert.equal(pressed(enter, "Escape"), false);
  });

  it("does nothing while it confirms a word being composed (Japanese, Chinese, Korean)", () => {
    assert.equal(pressed({ ...enter, isComposing: true }, "Enter"), false);
    assert.equal(pressed({ ...enter, nativeEvent: { isComposing: true } }, "Enter"), false);
    assert.equal(pressed({ ...enter, keyCode: 229, isComposing: false }, "Enter"), false); // Safari
  });
});

describe("sensitive data", () => {
  it("is named in the interface's words", () => {
    addTexts("en", appEn);
    showIn("en");
    assert.equal(sensitiveName("a One AI Memory token"), "a One AI Memory token");
    assert.equal(sensitiveName("something new"), null);
    assert.equal(sensitiveName("toString"), null);
  });
});
