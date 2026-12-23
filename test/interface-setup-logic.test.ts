/** The setup wizard's decisions that need no drawing: the step shown, the notices, the introduction's text. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LANGUAGES } from "../web/src/i18n/translate.ts";
import { noticeIn, wrongAppUrl } from "../web/src/pages/setup/notice.ts";
import { answerNameIn, chosenRules, INITIAL_RULES, ownRule } from "../web/src/pages/setup/profile.ts";
import { railOf, type Wizard } from "../web/src/pages/setup/steps.ts";

describe("the wizard's rail", () => {
  const status = { step: "profile", app: { name: "Memory", htmlUrl: "" }, repo: "ada/ai-memory" } as Wizard;

  it("says what came of the steps already done", () => {
    assert.deepEqual(
      railOf(status).map(({ state, sub }) => [state, sub.key, sub.values]),
      [
        ["done", "setup.step1.subDone", { name: "Memory" }],
        ["done", "setup.step2.subDone", { repo: "ai-memory" }],
        ["current", "setup.step3.sub", undefined],
        ["todo", "setup.step4.sub", undefined],
      ],
    );
  });

  it("keeps signing in as part of the first step", () => {
    assert.deepEqual(railOf({ ...status, step: "signin" }).map(({ state }) => state), ["current", "todo", "todo", "todo"]);
  });
});

describe("a way back from GitHub", () => {
  it("is read from the query string", () => {
    assert.deepEqual(noticeIn("?setup=expired"), { kind: "expired" });
    assert.deepEqual(noticeIn("?signin=expired"), { kind: "signinExpired" });
    assert.equal(noticeIn("?setup=unknown"), null);
  });

  it("leads to the settings of the app made under another account, and ignores what is not a GitHub name", () => {
    const wrong = noticeIn("?setup=wrong_account&app=my-app&account=acme&type=Organization");
    assert.equal(wrong?.kind === "wrongAccount" && wrongAppUrl(wrong), "https://github.com/organizations/acme/settings/apps/my-app/advanced");
    const forged = noticeIn("?setup=wrong_account&app=a/../b&account=x.y");
    assert.deepEqual(forged, { kind: "wrongAccount", app: null, account: null, organization: false });
  });
});

describe("the introduction", () => {
  it("can name every language of the interface", () => {
    for (const { code } of LANGUAGES) assert.doesNotMatch(answerNameIn("en", code), /^setup\./);
  });

  it("writes the ticked rules that say something, in the memory's language", () => {
    const own = ownRule(INITIAL_RULES);
    assert.equal(own.id, 5);
    assert.deepEqual(chosenRules([...INITIAL_RULES, { ...own, text: "  " }], "it", "en"), [
      "Rispondi in inglese.",
      "Non salvare dati sensibili nella memoria.",
      "Prima di proporre codice, leggi le regole del progetto.",
    ]);
  });
});
