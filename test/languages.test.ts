/**
 * A memory in every language it can be written in: the starter notes use the language's own
 * words (src/layouts.ts), and the server reads them back: the language from the file names,
 * proposals, rules, a project's status and its next steps.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { t } from "../src/i18n.ts";
import { LAYOUTS, MEMORY_LANGS } from "../src/layouts.ts";
import { decisionOf, formatRule, parseProposals } from "../src/proposals.ts";
import { statusOf } from "../src/search.ts";
import { insertRule, openSteps } from "../src/sections.ts";
import { buildContext, STARTERS, starterFiles } from "../src/templates.ts";
import { memoryProtocol } from "../src/tools/protocol.ts";
import { findSecret } from "../src/guard.ts";
import { fold } from "../src/text.ts";
import {
  isDecisionsHeading,
  isNextStepsHeading,
  isRulesHeading,
  isRulesSectionOf,
  isStatusHeading,
  layoutOf,
  memoryLangOf,
  splitRule,
  withoutProblemLabel,
} from "../src/vocabulary.ts";
import { rulesOf } from "./helpers.ts";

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
      for (const title of [layout.headings.status, layout.headings.nextSteps, layout.headings.projectRules, layout.headings.decisions]) assert.match(project, heading(title));
      for (const name of [layout.proposals, layout.lessons, layout.projects, layout.journal, layout.projectTemplate]) {
        assert.ok(starter.context.includes(name), `the memory map names ${name}`);
      }
      for (const placeholder of ["{name}", "{work}", "{answerLanguage}", "{rules}"]) assert.equal(times(starter.context, placeholder), 1, placeholder);
    });

    it("has its section headings recognized however they are typed", () => {
      const { headings } = layout;
      const typed = (title: string) => [title, fold(title), title.normalize("NFD"), `${title}:`, `${title} (2026)`];
      for (const title of typed(headings.status)) assert.ok(isStatusHeading(title), title);
      for (const title of typed(headings.nextSteps)) assert.ok(isNextStepsHeading(title), title);
      for (const title of typed(headings.decisions)) assert.ok(isDecisionsHeading(title), title);
      for (const title of typed(headings.globalRules)) assert.ok(isRulesHeading(title) && isRulesSectionOf(layout.context, title), title);
      for (const title of typed(headings.projectRules)) assert.ok(isRulesHeading(title) && isRulesSectionOf(layout.projectTemplate, title), title);
      for (const title of [headings.status, headings.nextSteps, headings.decisions]) assert.ok(!isRulesHeading(title), title);
      assert.ok(!isStatusHeading(`${headings.status}xyz`), "only whole words");
    });

    it("has its rules and lessons taken apart by their labels", () => {
      const { colon, period, space, problem, labels } = layout;
      const line = formatRule({ rule: "Keep it short", when: "always", why: "time" }, lang);
      assert.deepEqual(splitRule(line), { rule: `Keep it short${period}`, when: "always", why: "time" });
      assert.deepEqual(splitRule(`Keep it short${period}${space}${fold(labels.why)}${colon}time`), { rule: `Keep it short${period}`, when: "", why: "time" });
      assert.ok(starter.lessons.includes(problem), "the lessons file shows the label");
      assert.equal(withoutProblemLabel(`**${problem}${colon.trim()}** npm fails`), "npm fails");
      assert.equal(withoutProblemLabel(`${problem}${colon}npm fails`), "npm fails");
    });

    it("has a password spotted by its words for it, wherever it is written", () => {
      for (const word of layout.passwordWords) {
        for (const text of [`${word}: hunter2xyz`, `**${word}:** hunter2xyz`, `| ${word} | hunter2xyz |`, `${word}：hunter2xyz`]) assert.equal(findSecret(text), "a password", text);
        assert.equal(findSecret(`${word}: 1Password`), null, "where it is kept can be written");
      }
    });

    it("fills the profile in once, and starts with its default rules", () => {
      const context = buildContext(lang, { name: "Ada", work: "{rules}" });
      assert.equal(times(context, "{rules}"), 1, "the owner's text is not read as a placeholder");
      assert.deepEqual(rulesOf(context), starter.defaultRules);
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
      assert.ok(rulesOf(insertRule(files[layout.context]!, layout.context, line, lang)).includes(line));
      assert.ok(rulesOf(insertRule(project, layout.projectTemplate, line, lang)).includes(line));
      assert.match(insertRule("# X\n", layout.context, line, lang), heading(layout.headings.globalRules), "a missing section gets the language's heading");
    });

    it("tells assistants where its projects are and where a rule's scope is, in its words", () => {
      const settings = { protectedPaths: [layout.context], blockSensitive: true, semanticSearch: true, noteSizeLimit: 16_384, noteSizeMode: "warn" as const };
      const protocol = memoryProtocol({ mode: "write", folders: null, settings, layout: layoutOf(lang, []) });
      assert.ok(protocol.includes(`${layout.projects}<name>.md`), "the projects folder");
      assert.ok(protocol.includes(`"${layout.labels.when}"`), "the scope label");
      assert.ok(protocol.includes(layout.proposals), "the proposals file");
    });

    it("recognizes the owner's decisions on proposals in the history", () => {
      assert.deepEqual(decisionOf(`${t(lang, "proposalApproved")}: Keep it short`), { decision: "approved", rule: "Keep it short" });
      assert.deepEqual(decisionOf(`${t(lang, "proposalDiscarded")}: Keep it short`), { decision: "discarded", rule: "Keep it short" });
    });

    it("shows a project's status and its open next steps", () => {
      assert.ok(statusOf(project), "the status line");
      assert.equal(openSteps(project.replace("- [ ] …", "- [ ] Ship it")).at(0)?.text, "Ship it");
    });
  });
}
