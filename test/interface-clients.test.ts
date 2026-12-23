/** Who wrote something, and with which app: everything comes from the one list of apps, web/src/clients.ts. */

import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { CLIENTS, clientOf } from "../web/src/clients.ts";
import { appEn } from "../web/src/i18n/messages/app.en.ts";
import { connectEn } from "../web/src/i18n/messages/connect.en.ts";
import { addTexts, showIn, t } from "../web/src/i18n/translate.ts";
import { assistantOf, whoOf } from "../web/src/who.ts";

before(() => {
  addTexts("en", { ...appEn, ...connectEn });
  showIn("en");
});

const URL = "https://memory.example/mcp";

describe("the apps", () => {
  it("are recognised when they connect by themselves", () => {
    for (const client of CLIENTS) {
      // The others come in with a token, or with the connection of another app.
      const signsIn = client.guide(URL, t).check === "new" && client.id !== "other";
      assert.equal(client.matches !== undefined, signsIn, `${client.id}: matches`);
      if (signsIn) assert.equal(clientOf(client.name(t))?.id, client.id, client.name(t));
    }
  });

  it("are recognised by the names they really give, and by the owner's names for them", () => {
    const names = {
      "Claude Code (memory)": "claude-code",
      "claude-code": "claude-code",
      "Claude Code by Anthropic": "claude-code",
      Anthropic: "claude",
      "Claude on my phone": "claude",
      "OpenAI Codex": "codex",
      "openai-mcp": "chatgpt",
      "Gemini CLI MCP Client": "gemini",
      Antigravity: "gemini",
      "Visual Studio Code": "vscode",
      "VS Code": "vscode",
      "GitHub Copilot CLI": "copilot-cli",
      "LM Studio": "lmstudio",
    };
    for (const [name, id] of Object.entries(names)) assert.equal(clientOf(name)?.id, id, name);
    assert.equal(clientOf("Laptop", "Cursor")?.id, "cursor");
    for (const name of ["Perplexity", "My script", "", null]) assert.equal(clientOf(name), null, String(name));
  });
});

describe("a badge", () => {
  it("has the app's initials and colours of the connect page", () => {
    for (const client of CLIENTS.filter((c) => c.matches)) {
      const { initials, color, ink } = assistantOf(client.name(t));
      assert.deepEqual({ initials, color, ink }, { initials: client.initials, color: client.color, ink: client.ink }, client.id);
    }
  });

  it("is the owner's only for what the owner did in the app", () => {
    const you = assistantOf("You", "web");
    assert.equal(you.color, "var(--accent)");
    assert.equal(assistantOf("Perplexity web", "Perplexity").initials, "PW");
    assert.equal(assistantOf("web").initials, "WE");
    assert.equal(assistantOf(null).initials, "?");
  });

  it("names the owner in the page's words, and an assistant as its connection", () => {
    assert.equal(whoOf({ client: "web", label: "web" }, "You"), "You");
    assert.equal(whoOf({ client: "Claude", label: "Claude at work" }, "You"), "Claude at work");
  });
});
