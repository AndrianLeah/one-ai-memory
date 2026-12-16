/**
 * A memory in every language it can be written in: the starter notes use the language's own
 * words (src/layouts.ts), and the server reads them back: the language from the file names,
 * proposals, rules, a project's status and its next steps.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { openSteps } from "../src/health.ts";
import { LAYOUTS, MEMORY_LANGS } from "../src/layouts.ts";
import { formatRule, insertRule, parseProposals, rulesOf } from "../src/proposals.ts";
import { statusOf } from "../src/search.ts";
import { buildContext, memoryLangOf, STARTERS, starterFiles } from "../src/templates.ts";
import { memoryProtocol, type Session } from "../src/tools.ts";

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const heading = (title: string) => new RegExp(`^## ${escape(title)}$`, "m");
const times = (text: string, part: string) => text.split(part).length - 1;

for (const lang of MEMORY_LANGS) {
  const layout = LAYOUTS[lang];
  const starter = STARTERS[lang];
  const files = starterFiles(lang);
  const project = files[layout.projectTemplate]!;

  describe(`a memory in ${lang}`, () => {
    it("is recognized from its file names", () => {
      assert.equal(memoryLangOf(Object.keys(files)), lang);
      assert.equal(memoryLangOf([...Object.keys(files), `${layout.journal}2026-12.md`, `${layout.projects}x.md`]), lang);
    });

    it("has the sections and names the server reads", () => {
      assert.match(files[layout.context]!, heading(layout.headings.globalRules));
      for (const title of [layout.headings.status, layout.headings.nextSteps, layout.headings.projectRules]) assert.match(project, heading(title));
      for (const name of [layout.proposals, layout.lessons, layout.projects, layout.journal, layout.projectTemplate]) {
        assert.ok(starter.context.includes(name), `the memory map names ${name}`);
      }
      for (const placeholder of ["{name}", "{work}", "{answerLanguage}", "{rules}"]) assert.equal(times(starter.context, placeholder), 1, placeholder);
    });

    it("fills the profile in once, and starts with its default rules", () => {
      const context = buildContext(lang, { name: "Ada", work: "{rules}" });
      assert.equal(times(context, "{rules}"), 1, "the owner's text is not read as a placeholder");
      assert.deepEqual(rulesOf(context, layout.context), starter.defaultRules);
      assert.ok(starter.defaultRules[0]!.includes(`${layout.labels.why}${layout.colon}`), "the first rule says why, in the rule format");
    });

    it("reads a proposal written with its labels", async () => {
      const { labels, colon } = layout;
      const shown = (field: keyof typeof labels) =>
        [labels[field], ...Object.entries(layout.aliases).filter(([, f]) => f === field).map(([alias]) => alias)].some((word) =>
          starter.proposals.toLowerCase().includes(`${word}${colon}`.toLowerCase()),
        );
      for (const field of Object.keys(labels) as Array<keyof typeof labels>) assert.ok(shown(field), `the proposals file shows "${labels[field]}"`);
      const entry = [
        "### 2026-12-16 · Claude",
        "",
        `- ${labels.rule}${colon}Keep it short`,
        `- ${labels.target}${colon}context.md`,
        `- ${labels.group}${colon}Answers`,
        `- ${labels.when}${colon}always`,
        `- ${labels.why}${colon}time`,
        "",
      ].join("\n");
      const [proposal] = await parseProposals(`${starter.proposals}\n${entry}`);
      assert.deepEqual(
        [proposal?.kind, proposal?.rule, proposal?.target, proposal?.group, proposal?.when, proposal?.why],
        ["add", "Keep it short", "context.md", "Answers", "always", "time"],
      );
      const [change] = await parseProposals(`### 2026-12-16 · Claude\n\n- ${labels.rule}${colon}New\n- ${labels.replaces}${colon}Old\n`);
      const [removal] = await parseProposals(`### 2026-12-16 · Claude\n\n- ${labels.remove}${colon}Old\n`);
      assert.deepEqual([change?.kind, change?.replaces, removal?.kind, removal?.rule], ["change", "Old", "remove", "Old"]);
    });

    it("writes a rule line in its words, under its rules", () => {
      const { labels, colon, period, space } = layout;
      const line = formatRule({ rule: "Keep it short", when: "always", why: "time" }, lang);
      assert.equal(line, `Keep it short${period}${space}${labels.when}${colon}always${period}${space}${labels.why}${colon}time${period}`);
      assert.ok(rulesOf(insertRule(files[layout.context]!, layout.context, line, lang), layout.context).includes(line));
      assert.ok(rulesOf(insertRule(project, layout.projectTemplate, line, lang), layout.projectTemplate).includes(line));
      assert.match(insertRule("# X\n", layout.context, line, lang), heading(layout.headings.globalRules), "a missing section gets the language's heading");
    });

    it("tells assistants where its projects are and where a rule's scope is, in its words", () => {
      const session = { githubId: "1", login: "me", label: "Test", clientName: "test", canWrite: true, protectedPaths: [layout.context] };
      const protocol = memoryProtocol({ ...session, projectsFolder: layout.projects, proposalsFile: layout.proposals } as Session);
      assert.ok(protocol.includes(`${layout.projects}<name>.md`), "the projects folder");
      assert.ok(protocol.includes(`"${layout.labels.when}"`), "the scope label");
      assert.ok(protocol.includes(layout.proposals), "the proposals file");
    });

    it("shows a project's status and its open next steps", () => {
      assert.ok(statusOf(project), "the status line");
      assert.equal(openSteps(project.replace("- [ ] …", "- [ ] Ship it")).at(0)?.text, "Ship it");
    });
  });
}
