import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseProposals, proposalTarget, unreadable } from "../src/proposals.ts";

const one = async (body: string) => (await parseProposals(`### 2026-12-23 · Claude\n\n${body}\n`))[0]!;

describe("reading a proposal", () => {
  it("keeps the marks that belong to the rule, and drops the ones around it", async () => {
    assert.equal((await one("- Rule: Run `npm test`")).rule, "Run `npm test`");
    assert.equal((await one("- Rule: `pnpm` is the package manager")).rule, "`pnpm` is the package manager");
    assert.equal((await one("- Rule: `npm test` before `git push`")).rule, "`npm test` before `git push`");
    assert.equal((await one('- Rule: "Answer in English."')).rule, "Answer in English.");
    assert.equal((await one("- Rule: “Answer in English.”")).rule, "Answer in English.");
    assert.equal((await one('- Rule: Say "no"')).rule, 'Say "no"');
    assert.equal((await one("- Where: `context.md`")).target, "context.md");
  });

  it("reads the file it names, whatever characters its name has", () => {
    const paths = ["context.md", "App.md", "projects/My App.md", "projects/App (old).md"];
    assert.deepEqual(proposalTarget("projects/My App.md", paths), { path: "projects/My App.md", named: true });
    assert.deepEqual(proposalTarget("in `projects/App (old).md`, at the end", paths), { path: "projects/App (old).md", named: true });
    assert.deepEqual(proposalTarget("the note projects/new.md", paths), { path: "projects/new.md", named: true });
    assert.deepEqual(proposalTarget("projects/New App.md", paths), { path: "projects/New App.md", named: true });
    assert.deepEqual(proposalTarget("the global rules", paths), { path: "context.md", named: false });
    assert.deepEqual(proposalTarget(null, paths), { path: "context.md", named: false });
  });

  it("goes to the file it names first, never to the proposals file", () => {
    const paths = ["context.md", "proposals.md", "projects/app.md", "github-pages.md"];
    const target = (text: string) => proposalTarget(text, paths).path;
    assert.equal(target("context.md (it is in projects/app.md now)"), "context.md");
    assert.equal(target("context.md, the details stay in github-pages.md"), "context.md");
    assert.equal(target("`projects/app.md`, not context.md"), "projects/app.md");
    assert.equal(target("`context.md` (assistants propose it in proposals.md)"), "context.md");
    assert.deepEqual(proposalTarget("proposals.md", paths), { path: "context.md", named: false });
    assert.equal(target("projects/app.mdの「規則」"), "projects/app.md");
  });

  it("takes a field's text from the next line when its own has none", async () => {
    const removal = await one("- Remove:\n  Use tabs.\n- Where: context.md");
    assert.deepEqual([removal.kind, removal.rule, removal.target], ["remove", "Use tabs.", "context.md"]);
    assert.equal((await one("**Rule**:\n\nUse pnpm.")).rule, "Use pnpm.");
    const change = await one("- Rule:\n  - Use bun.\n- Replaces:\n  Use npm.\n- Why:");
    assert.deepEqual([change.kind, change.rule, change.replaces, change.why], ["change", "Use bun.", "Use npm.", null]);
  });
});

describe("what an assistant may append to the proposals file", () => {
  const heading = "### 2026-12-23 · Claude\n\n";

  it("is one readable entry", async () => {
    assert.equal(await unreadable(`${heading}- Rule: Use pnpm.\n- When: always`), null);
    assert.equal(await unreadable(`${heading}Use pnpm everywhere.`), null, "plain words are the rule");
    assert.equal(await unreadable(`${heading}- Remove: Use npm.`), null);
  });

  it("is refused when the entry would be lost, split or joined to another", async () => {
    assert.match((await unreadable(`${heading}- Rule: One.\n- Rule: Two.`))!, /one entry/i);
    assert.match((await unreadable(`${heading}### Another\n\n- Rule: Two.`))!, /heading/i);
    assert.match((await unreadable(`${heading}## Mine\n\n- Rule: Two.`))!, /heading/i);
    assert.match((await unreadable(`${heading}- When: always`))!, /no rule/i);
    assert.match((await unreadable(`${heading}- Remove:\n- Where: context.md`))!, /no text/i);
    assert.match((await unreadable(`${heading}- Rule: Use bun.\n- Replaces:`))!, /no text/i);
    assert.match((await unreadable("- Remove: Use pnpm."))!, /heading/i);
  });
});
