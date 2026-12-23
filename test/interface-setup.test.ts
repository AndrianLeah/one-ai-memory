/** The setup wizard's pages: what a press asks of the server, and what its choices offer. */

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createElement } from "react";
import type { SetupStatus } from "../src/api-types.ts";
import { LANGUAGES } from "../web/src/i18n/translate.ts";
import { type Interface, openInterface, settled } from "./interface-page.ts";

let page: Interface;
before(async () => {
  page = await openInterface();
});
after(() => page?.close());

type Wizard = Extract<SetupStatus, { mode: "wizard" }>;

const wizard = (step: Wizard["step"], more: Partial<Wizard> = {}): Wizard => ({
  mode: "wizard",
  step,
  signedIn: true,
  ownerLogin: "ada",
  ownerMissing: false,
  lang: "en",
  mcpUrl: "https://memory.example/mcp",
  newRepoUrl: "https://github.com/new?name=ai-memory",
  installUrl: null,
  installationUrl: null,
  app: null,
  repo: null,
  repoCandidates: [],
  publicRepos: [],
  codeRepo: null,
  error: null,
  ...more,
});

/** The wizard on one step, with a new status that never arrives. */
async function draw(status: Wizard) {
  const { SetupPage } = await page.load<typeof import("../web/src/pages/setup.tsx")>("pages/setup.tsx");
  page.asked();
  return page.draw(createElement(SetupPage, { status, reload: () => new Promise<void>(() => undefined) }));
}

const routes = () => page.asked().map((asked) => asked.route);

/** Presses twice before the page is drawn again, and once more after the server has answered. */
async function pressThrice(press: () => void): Promise<string[]> {
  press();
  press();
  await settled();
  press();
  await settled();
  return routes();
}

describe("a press in the setup wizard", () => {
  it("is sent once, and no other until the new status is there: checking the repository", async () => {
    page.answer(() => ({}));
    const { props } = await draw(wizard("repo"));
    assert.deepEqual(await pressThrice(props({ children: "Check again" }).onClick), ["POST /api/setup/recheck"]);
  });

  it("is sent once: skipping the introduction", async () => {
    page.answer(() => ({ ok: true }));
    const { props } = await draw(wizard("profile"));
    assert.deepEqual(await pressThrice(props({ children: "Skip" }).onClick), ["POST /api/setup/profile"]);
  });

  it("is sent once: saving the introduction, also with Enter", async () => {
    page.answer(() => ({ ok: true }));
    const { props } = await draw(wizard("profile"));
    const submit = props({ tag: "form" }).onSubmit;
    assert.deepEqual(await pressThrice(() => submit({ preventDefault: () => undefined })), ["POST /api/setup/profile"]);
  });

  it("is sent once: finishing", async () => {
    page.answer(() => new Promise(() => undefined));
    const { props } = await draw(wizard("connect"));
    assert.deepEqual(await pressThrice(props({ children: "Done, open my memory" }).onClick), ["POST /api/setup/finish"]);
  });

  it("is sent once: creating the GitHub App", async () => {
    page.answer(() => new Promise(() => undefined));
    const { props } = await draw(wizard("github"));
    const submit = props({ tag: "form" }).onSubmit;
    assert.deepEqual(await pressThrice(() => submit({ preventDefault: () => undefined, currentTarget: {} })), ["POST /api/setup/github"]);
  });
});

describe("the wizard's choices", () => {
  it("offer the interface's languages to answer in, with the same names", async () => {
    const { html } = await draw(wizard("profile"));
    const lists = html.split("<select").slice(1).map((list) => [...list.slice(0, list.indexOf("</select>")).matchAll(/value="(\w+)"/g)].map((m) => m[1]));
    assert.equal(lists.length, 2, "the interface's language and the answers'");
    assert.deepEqual(lists[1], LANGUAGES.map((language) => language.code));
    assert.match(html, new RegExp(`<option value="${LANGUAGES.at(-1)!.code}"[^>]*>${LANGUAGES.at(-1)!.name}</option>`));
  });

  it("name Connections without linking to it in the last step: no other page can open yet", async () => {
    const { ClientPicker } = await page.load<typeof import("../web/src/pages/connect/picker.tsx")>("pages/connect/picker.tsx");
    const { props } = await draw(wizard("connect"));
    assert.equal(props({ component: ClientPicker }).inSetup, true);
  });
});
