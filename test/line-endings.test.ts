/**
 * Notes written on Windows end their lines with CRLF. Every reader finds in them what it
 * finds in the same note with LF, and every edit keeps the note's own line ending.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { healthOf, linksOf } from "../src/health.ts";
import { LAYOUTS } from "../src/layouts.ts";
import { parseProposals, removeProposal } from "../src/proposals.ts";
import { searchFiles, statusOf, summaryOf, titleOf } from "../src/search.ts";
import { alreadySays, defaultGroup, findItem, groupsOf, insertLine, insertRule, openSteps, removeItem, replaceItem, sectionsOf, similarRule } from "../src/sections.ts";
import { passagesOf } from "../src/semantic/passages.ts";
import { excerpt } from "../src/semantic/search.ts";
import { rulesOf } from "./helpers.ts";

const crlf = (text: string) => text.replace(/\n/g, "\r\n");
/** The text has no line that ends in LF alone. */
const onlyCrlf = (text: string) => !/(?<!\r)\n/.test(text);

const PROJECT = `# Plant Care

A small app that reminds me to water the plants.

## Status

Reminders work; the calendar is next.

## Next steps

- [ ] Add the calendar
- [x] Send reminders
- [ ] Ask the neighbours

## Project rules

### Code

- Use pnpm, never npm. When: always. Why: the lockfile.
- Write the tests first, before the code that makes them pass.

### Texts

1. Plain words

| Plant | Water |
| --- | --- |
| Basil | daily |

## Links

See [the lessons](lessons.md) and [nothing](missing.md).
`;

const PROPOSALS = `# Proposals

### 2026-12-16 · Claude

- Rule: Keep it short
- Where: context.md
- When: always

### 2026-12-17 · ChatGPT

- Remove: Use pnpm, never npm
- Why: we moved to bun
`;

describe("a note with CRLF line endings", () => {
  const same = <T>(name: string, read: (content: string) => T | Promise<T>, content = PROJECT) =>
    it(name, async () => {
      const lf = await read(content);
      assert.deepEqual(await read(crlf(content)), lf);
    });

  same("has the same sections and items", sectionsOf);
  same("has the same rules", (c) => rulesOf(c));
  same("has the same groups", (c) => groupsOf(c, "Links"));
  same("has the same default group", defaultGroup);
  same("has the same line a proposal names", (c) => findItem(c, "Use pnpm, never npm"));
  same("already says the same things", (c) => alreadySays(c, "Use pnpm, never npm"));
  same("has the same similar rule", (c) => similarRule(c, "Use pnpm and never use npm"));
  same("has the same open next steps", openSteps);
  same("has the same title, status and summary", (c) => [titleOf(c), statusOf(c), summaryOf(c)]);
  same("has the same links", (c) => linksOf("projects/plant-care.md", c, new Set(["lessons.md"])));
  same("has the same passages for search by meaning", (c) => passagesOf("projects/plant-care.md", c));
  same("has the same excerpt", (c) => excerpt(c, 20));
  same("has the same search hits", (c) => searchFiles(new Map([["projects/plant-care.md", c]]), "neighbours calendar").map((h) => ({ ...h, snippet: h.snippet })));
  same("has the same untitled entries", (c) => healthOf({ [LAYOUTS.en.lessons]: { content: c } }, {}, { context: 16_000, index: 200 }), "# Lessons\n\n### 2026-12-16 · Claude\n\nText\n");
  same(
    "has the same proposals",
    async (c) => (await parseProposals(c)).map(({ id: _id, body, ...rest }) => ({ ...rest, body: body.replace(/\r\n/g, "\n") })),
    PROPOSALS,
  );

  it("keeps its line endings through every edit", async () => {
    const path = "projects/plant-care.md";
    const item = (content: string) => findItem(content, "Use pnpm, never npm")!;
    const edits: Array<[string, (content: string) => string]> = [
      ["insertRule", (c) => insertRule(c, path, "New rule", "en")],
      ["insertRule, no section yet", (c) => insertRule(c.split("## Project rules")[0]!, path, "New rule", "en")],
      ["insertLine in a list", (c) => insertLine(c, path, "New rule", "Project rules › Code", "en")],
      ["insertLine in an empty section", (c) => insertLine(c, path, "New rule", "Links", "en")],
      ["replaceItem", (c) => replaceItem(c, item(c), "Use bun")],
      ["replaceItem in a table", (c) => replaceItem(c, findItem(c, "Basil · daily")!, "Basil · weekly")],
      ["removeItem", (c) => removeItem(c, item(c))],
    ];
    for (const [name, edit] of edits) {
      const next = edit(crlf(PROJECT));
      assert.equal(next, crlf(edit(PROJECT)), name);
      assert.ok(onlyCrlf(next), name);
    }
    const [first] = await parseProposals(crlf(PROPOSALS));
    const removed = await removeProposal(crlf(PROPOSALS), first!.id);
    assert.ok(onlyCrlf(removed!.content), "removeProposal");
    assert.match(removed!.content, /ChatGPT/);
    assert.doesNotMatch(removed!.content, /Keep it short/);
  });
});
