/** A note's structure (src/sections.ts): which lines are rules, and edits that leave the rest of the note alone. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { alreadySays, findItem, insertLine, insertRule, itemWithText, openSteps, removeItem, replaceItem, ruleWithScope, sectionByName, sectionsOf, taskNames, tickTask, unticked } from "../src/sections.ts";
import { rulesOf } from "./helpers.ts";

const CONTEXT = "context.md";
const note = (rules: string, rest = "") => `# Me\n\n## Global rules\n\n${rules}\n${rest}`;

describe("a rule over several lines", () => {
  const wrapped = note("- Use pnpm, never npm,\n  in every repository. When: always.\n- Be concise.");

  it("is read whole", () => {
    assert.deepEqual(
      sectionsOf(wrapped).flatMap((s) => s.items.map((i) => i.text)),
      ["Use pnpm, never npm, in every repository. When: always.", "Be concise."],
    );
    assert.deepEqual(rulesOf(wrapped), ["Use pnpm, never npm, in every repository. When: always.", "Be concise."]);
  });

  it("is not cut in two by a new rule", () => {
    const last = note("- Be concise.\n- Use pnpm, never npm,\n  in every repository.");
    const expected = note("- Be concise.\n- Use pnpm, never npm,\n  in every repository.\n- New rule");
    assert.equal(insertRule(last, CONTEXT, "New rule", "en"), expected);
    assert.equal(insertLine(last, CONTEXT, "New rule", "Global rules", "en"), expected);
  });

  it("is replaced whole", () => {
    assert.equal(replaceItem(wrapped, findItem(wrapped, "Use pnpm, never npm")!, "Use bun."), note("- Use bun.\n- Be concise."));
  });
});

describe("a rule with a list under it", () => {
  const nested = note("- Name branches by kind:\n  - fix/ for a bug\n  - add/ for a feature\n- Be concise.");

  it("keeps the list when its own text changes", () => {
    assert.equal(
      replaceItem(nested, findItem(nested, "Name branches by kind")!, "Name every branch by kind:"),
      note("- Name every branch by kind:\n  - fix/ for a bug\n  - add/ for a feature\n- Be concise."),
    );
  });

  it("goes away with its list", () => {
    assert.equal(removeItem(nested, findItem(nested, "Name branches by kind")!), note("- Be concise."));
  });
});

describe("code in a note", () => {
  const code = "```bash\n# install\n- not a rule\n```";

  it("neither ends the rules nor adds to them", () => {
    const content = note(`- Use pnpm.\n\n${code}\n\n- Be concise.`, "\n## Projects\n\n- One\n");
    assert.deepEqual(rulesOf(content), ["Use pnpm.", "Be concise."]);
    assert.equal(insertRule(content, CONTEXT, "New rule", "en"), note(`- Use pnpm.\n\n${code}\n\n- Be concise.\n- New rule`, "\n## Projects\n\n- One\n"));
  });

  it("under a rule, with an empty line in it, does not hide the rules after it", () => {
    const content = note("- Run it so:\n  ```bash\n  npm ci\n\n  npm test\n  ```\n- Be concise.");
    assert.deepEqual(
      sectionsOf(content).flatMap((s) => s.items.map((i) => i.text)),
      ["Run it so:", "Be concise."],
    );
  });

  it("does not end the next steps", () => {
    const content = "# P\n\n## Next steps\n\n- [ ] One\n\n```bash\n# comment\n- [ ] not a step\n```\n\n- [ ] Two\n\n## Goal\n\n- [ ] Not a step\n";
    assert.deepEqual(openSteps(content), [
      { line: 4, text: "One" },
      { line: 11, text: "Two" },
    ]);
  });
});

describe("code that starts in a list item, or that nobody closed", () => {
  const rest = "- Use tabs.\n\n## Next steps\n\n- [ ] Ship it\n";
  const texts = (content: string) => sectionsOf(content).map((section) => [section.title, ...section.items.map((item) => item.text)]);
  const cases: Array<[why: string, item: string, text: string]> = [
    ["the block opens after the bullet", "- ```sh\n  npm test\n  ```\n", "```sh"],
    ["the block opens after the number", "1. ```bash\n   npm test\n   ```\n", "```bash"],
    ["the opening marks follow other words", "- Fix: ```js\n  run()\n  ```\n", "Fix: ```js run()"],
    ["nothing closes the block under it", "- Run:\n  ```sh\n  npm test\n", "Run:"],
  ];
  for (const [why, item, text] of cases) {
    it(`leaves the rest of the note alone when ${why}`, () => {
      const content = `## Rules\n\n${item}${rest}`;
      assert.deepEqual(texts(content), [["Rules", text, "Use tabs."], ["Next steps", "[ ] Ship it"]]);
      const [first] = sectionsOf(content)[0]!.items;
      assert.equal(removeItem(content, first!), `## Rules\n\n${rest}`);
      assert.deepEqual(openSteps(content).map((step) => step.text), ["Ship it"]);
      assert.match(insertLine(content, "a.md", "New", "Next steps", "en"), /- \[ \] Ship it\n- \[ \] New\n$/);
    });
  }

  it("is replaced with the item that is nothing else", () => {
    const content = `## Rules\n\n${cases[0]![1]}${rest}`;
    assert.equal(replaceItem(content, sectionsOf(content)[0]!.items[0]!, "Run the tests."), `## Rules\n\n- Run the tests.\n${rest}`);
  });
});

describe("where a list item ends", () => {
  it("is before a horizontal rule, a quote, a comment and what follows its code", () => {
    for (const after of ["---\nSigned by me", "* * *\nSigned", "> A quote", "<!-- a comment -->"]) {
      const content = `## Rules\n\n- One\n- Two\n${after}\n`;
      assert.deepEqual(sectionsOf(content)[0]!.items.map((item) => item.text), ["One", "Two"], after);
      assert.equal(replaceItem(content, findItem(content, "Two")!, "Three"), `## Rules\n\n- One\n- Three\n${after}\n`);
    }
    const code = "## Rules\n\n- Run:\n  ```\n  x\n  ```\nA paragraph.\n";
    assert.equal(removeItem(code, findItem(code, "Run:")!), "## Rules\n\nA paragraph.\n");
  });

  it("is found in one pass, however many empty lines are between the items", () => {
    const content = `## Log\n\n${"- One\n\n".repeat(20_000)}`;
    const started = performance.now();
    assert.equal(sectionsOf(content)[0]!.items.length, 20_000);
    assert.ok(performance.now() - started < 1_500, "each empty line must not read the note from its start");
  });
});

describe("a heading underlined instead of marked", () => {
  const titles = (content: string) => sectionsOf(content).map((section) => [section.depth, section.title]);

  it("is a heading as the page draws it", () => {
    assert.deepEqual(titles("My *site*\n===\n\nProject rules\n---\n\n- One\n\nText\n"), [[1, "My site"], [2, "Project rules"]]);
    assert.deepEqual(titles("Over two\r\n  lines\r\n-\r\n"), [[2, "Over two lines"]]);
  });

  it("is not one where the line only draws a rule, or is under something else than a paragraph", () => {
    for (const above of ["- One", "- One\nwrapped", "> A quote", "> A quote\nwrapped", "## Marked", "```\ncode\n```", "<!-- a comment -->", "Text\n", "    code", "[1]: https://example.com"]) {
      assert.deepEqual(titles(`${above}\n---\n`).filter(([, title]) => title !== "Marked"), [], above);
    }
  });

  it("holds the rules under it, and takes a new one", () => {
    const content = "Site\n====\n\nProject rules\n-------------\n\n- One\n- Two\n\nNext steps\n----------\n\n- [ ] Ship\n";
    assert.deepEqual(sectionsOf(content).map((section) => [section.path, section.rules, section.items.map((item) => item.n)]), [
      ["Site", false, []],
      ["Project rules", true, [1, 2]],
      ["Next steps", false, [null]],
    ]);
    assert.equal(insertLine(content, "projects/site.md", "Three", "Project rules", "en"), content.replace("- Two\n", "- Two\n- Three\n"));
    assert.equal(insertRule("Project rules\n---\n\nNext steps\n---\n", "projects/site.md", "One", "en"), "Project rules\n---\n\n- One\n\nNext steps\n---\n");
    assert.deepEqual(openSteps(content), [{ line: 12, text: "Ship" }]);
  });
});

describe("the template's empty rule", () => {
  const empty = "- …  When: … Why: …";

  it("is no rule, and the first one takes its place", () => {
    const content = `# P\n\n## Project rules\n\n${empty}\n\n## Technologies\n\n- …\n`;
    assert.deepEqual(sectionsOf(content).flatMap((section) => section.items.map((item) => item.n)), [null, null]);
    const one = insertRule(content, "projects/p.md", "Use tabs.", "en");
    assert.equal(one, `# P\n\n## Project rules\n\n- Use tabs.\n\n## Technologies\n\n- …\n`);
    assert.equal(insertLine(one, "projects/p.md", "Vite", "Technologies", "en"), `# P\n\n## Project rules\n\n- Use tabs.\n\n## Technologies\n\n- Vite\n`);
  });

  it("does not count among real ones", () => {
    const content = note(`- One\n${empty}\n- Two`);
    assert.deepEqual(sectionsOf(content)[1]!.items.map((item) => item.n), [1, null, 2]);
    assert.equal(insertRule(content, CONTEXT, "Three", "en"), note(`- One\n${empty}\n- Two\n- Three`));
  });
});

describe("a rule on one line", () => {
  it("says when it applies and why in the memory's own words, each a sentence", () => {
    const rule = { rule: "- Use pnpm", when: " installing ", why: "it is faster!" };
    assert.equal(ruleWithScope(rule, "en"), "Use pnpm. When: installing. Why: it is faster!");
    assert.equal(ruleWithScope({ ...rule, why: "" }, "it"), "Use pnpm. Quando: installing.");
    assert.equal(ruleWithScope({ ...rule, when: null, why: null }, "zh"), "Use pnpm。");
  });
});

describe("ticking a task", () => {
  const content = "# P\r\n\r\n## Next steps\r\n\r\n- [ ] **One** thing\r\n- [x] Two\r\n";

  it("changes its box alone, both ways", () => {
    assert.deepEqual(tickTask(content, 4, true), { content: content.replace("[ ]", "[x]"), task: "**One** thing" });
    assert.deepEqual(tickTask(content, 5, false), { content: content.replace("[x]", "[ ]"), task: "Two" });
  });

  it("knows every task by its words, ticked or not, but in a block of code", () => {
    const names = taskNames(`${content}\r\n\`\`\`md\r\n- [ ] Two\r\n\`\`\`\r\n> - [ ] [Three](a.md)\r\n`);
    assert.deepEqual([...names], [[4, "One thing"], [5, "Two"], [10, "Three"]]);
  });

  it("knows no task by words that another has too: which one is meant can't be told once the lines move", () => {
    assert.deepEqual([...taskNames("- [ ] Web\n  - [ ] Write tests\n- [ ] Server\n  - [x] Write *tests*\n- [ ] \n").values()], ["Web", "", "Server", "", ""]);
    assert.deepEqual(openSteps("## Next steps\n\n- [ ] Web\n- [ ] Tests\n\n## Later\n\n- [ ] Tests\n"), [{ line: 2, text: "Web" }, { line: 3, text: "Tests", twin: true }]);
  });

  it("counts the lines as the page does, with a lone carriage return too", () => {
    assert.equal(tickTask("old\rmac\n\n- [ ] A\n- [ ] B\n", 3, true)?.task, "A");
  });

  it("reaches a task in a quote, or after another marker, whose box the page draws too", () => {
    const quoted = "> - [ ] One\n>\n>> 1. [X] Two\n\n- - [ ] Three\n> * > - [ ] Four\n";
    assert.equal(tickTask(quoted, 0, true)?.content, quoted.replace("[ ] One", "[x] One"));
    assert.equal(tickTask(quoted, 2, false)?.content, quoted.replace("[X]", "[ ]"));
    assert.equal(tickTask(quoted, 4, true)?.content, quoted.replace("[ ] Three", "[x] Three"));
    assert.equal(tickTask(quoted, 5, true)?.content, quoted.replace("[ ] Four", "[x] Four"));
    assert.equal(tickTask("- [ ]\n  Text below\n", 0, true)?.content, "- [x]\n  Text below\n");
    assert.equal(tickTask("-   [ ] Far\n", 0, true)?.content, "-   [x] Far\n");
    assert.equal(tickTask("> [ ] no item\n", 0, true), null);
    assert.deepEqual(openSteps("## Next steps\n\n- [ ] Ours\n\n> - [ ] Someone else's\n"), [{ line: 2, text: "Ours" }], "a quoted task is no step of the project");
  });

  it("is all that two versions of a note may differ in, unticked", () => {
    assert.equal(unticked("- [x] One\r\n> 1. [X] Two\r\ntext [x] here\r\n"), "- [ ] One\r\n> 1. [ ] Two\r\ntext [x] here\r\n");
  });

  it("finds no task on another line", () => {
    for (const line of [0, 2, 3, 99, -1, Number.NaN]) assert.equal(tickTask(content, line, true), null, String(line));
  });
});

describe("finding the right line", () => {
  const find = (content: string, text: string, within: string | null = null) => {
    const item = findItem(content, text, within);
    return item && { line: item.start, path: item.path };
  };

  it("tells apart rules that differ only in when they apply", () => {
    const content = "## Rules\n\n- Use tabs. When: in Go.\n- Use tabs. When: in Makefiles.\n- When: writing Python, use 4 spaces.\n- When: writing docs, be brief.\n";
    assert.equal(find(content, "Use tabs. When: in Makefiles.")?.line, 3);
    assert.equal(find(content, "When: writing docs, be brief.")?.line, 5);
    assert.equal(alreadySays(content, "When: travelling, answer in English."), false);
    assert.equal(alreadySays(content, "Use tabs."), true, "the same rule without its scope is still a duplicate");
  });

  it("finds a section whose name ends in # or is written with its marks", () => {
    const content = "## Global rules\n\n### C#\n\n- Use var.\n\n### Go\n\n- Use tabs.\n";
    assert.match(insertLine(content, CONTEXT, "Use records.", "C#", "en"), /- Use var\.\n- Use records\.\n/);
    assert.match(insertLine(content, CONTEXT, "Use gofmt.", "### Go", "en"), /- Use tabs\.\n- Use gofmt\.\n/);
  });

  it("finds the section with the list, when the note has the name of its own rules", () => {
    const content = "# Rules\n\nHow I work.\n\n## Rules\n\n- One.\n- Two.\n";
    assert.equal(sectionByName(sectionsOf(content), "Rules")?.line, 4);
    assert.equal(insertLine(content, "projects/site.md", "Three.", "Rules", "en"), `${content}- Three.\n`);
  });

  it("finds the same words in the section asked for", () => {
    const content = "## Frontend\n\n- Vitest\n\n## Backend\n\n- Vitest\n";
    assert.equal(itemWithText(content, "Vitest", "Backend")?.start, 6);
    assert.equal(itemWithText(content, "Vitest", null), null, "two lines say it: neither is taken for the other");
    assert.equal(itemWithText(`${content}- Hono\n`, "Hono", null)?.start, 7);
    assert.equal(itemWithText(`${content}- Hono\n`, "Hono", "Frontend")?.start, 7, "moved to another section meanwhile");
    assert.equal(itemWithText(content, "Vitest", "Gone"), null);
    assert.equal(itemWithText(content, "Vite", "Backend"), null);
  });

  it("compares lines of languages written without spaces", () => {
    const content = "## グローバルルール\n\n- 回答は常に日本語で書いてください。\n- テストは毎回実行する。\n";
    assert.equal(find(content, "回答は日本語で書いてください")?.line, 2);
  });
});

describe("a changed line keeps the shape of its list", () => {
  it("goes on with a numbered list, another bullet or a task list", () => {
    const add = (list: string) => insertLine(`## Steps\n\n${list}\n`, "a.md", "New", "Steps", "en").split("\n").at(-2);
    assert.equal(add("1. One\n2. Two"), "3. New");
    assert.equal(add("1) One"), "2) New");
    assert.equal(add("* One"), "* New");
    assert.equal(add("- [x] One"), "- [ ] New");
    assert.equal(add("  - One"), "  - New");
  });

  it("keeps a task's checkbox when its text changes", () => {
    const content = "## Next steps\n\n- [ ] Ship\n";
    assert.equal(replaceItem(content, findItem(content, "Ship")!, "Ship 1.0"), "## Next steps\n\n- [ ] Ship 1.0\n");
  });

  it("keeps a table row's empty cells", () => {
    const content = "## Tools\n\n| Tool | Owner | Site |\n|---|---|---|\n| Vite |  | vite.dev |\n";
    const row = findItem(content, "Vite · vite.dev")!;
    assert.match(replaceItem(content, row, "Vite · vitejs.dev"), /\| Vite \| {2}\| vitejs\.dev \|/);
    assert.match(insertLine(content, "a.md", "Vitest", "Tools", "en"), /\| Vitest \| {2}\| {2}\|\n$/);
  });

  it("reads items indented by a few spaces, and what is nested under an empty line", () => {
    const content = "## Rules\n\n  - One\n  - Two\n\n- Three\n\n  - under three\n- Four\n";
    assert.deepEqual(sectionsOf(content)[0]!.items.map((item) => item.text), ["One", "Two", "Three", "Four"]);
    assert.equal(removeItem(content, findItem(content, "Three")!), "## Rules\n\n  - One\n  - Two\n\n- Four\n");
  });
});

describe("code in a note", () => {
  it("does not hide the sections after a line of code with its own closing marks", () => {
    assert.deepEqual(sectionsOf("## One\n\n```npm install```\n\n## Two\n").map((section) => section.title), ["One", "Two"]);
  });
});
