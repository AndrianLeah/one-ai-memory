/** The connect page's live check: which connection proves that the chosen app works, and what the check says then. */

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createElement } from "react";
import type { Connection } from "../src/api-types.ts";
import { type ClientId, clientById } from "../web/src/clients.ts";
import { connectedOne, lastCalls, nextLook } from "../web/src/pages/connect/connected.ts";
import { type Interface, openInterface } from "./interface-page.ts";

const connection = (id: string, clientName: string, more: Partial<Connection> = {}): Connection => ({
  id,
  kind: "oauth",
  label: clientName,
  clientName,
  mode: "write",
  folders: null,
  canWrite: true,
  createdAt: "2026-12-01T10:00:00.000Z",
  lastUsed: null,
  lastLoaded: null,
  activity: [],
  chats: { chats: 0, loaded: 0, first: 0, saved: 0 },
  ...more,
});

/** The connection that proves the guide of `app`, between what was there when it opened and what is there now. */
function proof(app: ClientId, was: Connection[], now: Connection[], tokenId: string | null = null): string | null {
  const client = clientById(app);
  const { check } = client.guide("https://memory.example/mcp", (key) => key);
  return connectedOne(client, check, now, lastCalls(was), tokenId)?.id ?? null;
}

describe("the connection that proves the chosen app works", () => {
  const claude = connection("c", "Claude", { lastUsed: "2026-12-23T09:00:00.000Z" });
  const chatgpt = connection("g", "ChatGPT", { lastUsed: "2026-12-23T08:00:00.000Z" });
  const now = "2026-12-23T10:00:00.000Z";

  it("is one that wasn't there, of that assistant or of an app that doesn't tell", () => {
    assert.equal(proof("codex", [claude], [claude, connection("n", "Codex")]), "n");
    assert.equal(proof("codex", [claude], [claude, connection("n", "codex-mcp-client")]), "n");
    assert.equal(proof("cursor", [claude], [claude, connection("n", "Grok")]), "n", "no name we know: it may well be the one");
    assert.equal(proof("codex", [claude], [claude, connection("n", "ChatGPT")]), "n", "another place of the same assistant");
    assert.equal(proof("codex", [claude], [claude]), null);
  });

  it("is not another assistant connected meanwhile, whatever its owner calls it", () => {
    assert.equal(proof("codex", [claude], [claude, connection("n", "Gemini CLI")]), null);
    assert.equal(proof("codex", [claude], [claude, connection("n", "Gemini CLI", { label: "Like Codex" })]), null);
    assert.equal(proof("other", [claude], [claude, connection("n", "Claude Code")]), "n", "for another app, any new one");
  });

  it("for an app that comes in with another's connection, is a new call of the same assistant's", () => {
    const was = [claude, chatgpt];
    assert.equal(proof("claude-code-web", was, [claude, { ...chatgpt, lastUsed: now }]), null, "a chat open in ChatGPT");
    assert.equal(proof("claude-code-web", was, [{ ...claude, lastUsed: now }, chatgpt]), "c");
    assert.equal(proof("claude-code-web", was, was), null);
  });

  it("counts a chat that just loaded the memory: the last use alone is written every ten minutes at most", () => {
    assert.equal(proof("claude-code-web", [claude], [{ ...claude, lastLoaded: "2026-12-23T09:03:00.000Z" }]), "c");
  });

  it("for a token, is its own first call", () => {
    const token = connection("t", "", { kind: "token", label: "Codex cloud" });
    assert.equal(proof("codex-cloud", [], [connection("n", "Codex"), token], "t"), null);
    assert.equal(proof("codex-cloud", [], [{ ...token, lastUsed: now }], "t"), "t");
  });
});

describe("the check", () => {
  let page: Interface;
  before(async () => {
    page = await openInterface("https://memory.example/connections/new");
  });
  after(() => page?.close());

  it("looks often for a minute, then less, and stops after ten", () => {
    assert.deepEqual([0, 59_999, 60_000, 599_999, 600_000].map(nextLook), [5_000, 5_000, 20_000, 20_000, null]);
  });

  it("links to Connections, except in the setup, which has no other page to open yet", async () => {
    const { CheckResult } = await page.load<typeof import("../web/src/pages/connect/check.tsx")>("pages/connect/check.tsx");
    const status = { state: "connected", connection: connection("n", "Codex") } as const;
    const draw = (inSetup: boolean) => page.draw(createElement(CheckResult, { status, kind: "new", app: "Codex", inSetup, onAgain: () => undefined })).html;
    assert.match(draw(false), /Connected: Codex.*It&#x27;s in <a href="\/connections">Connections<\/a>\./);
    assert.match(draw(true), /Connected: Codex.*It&#x27;s in Connections\./);
  });
});
