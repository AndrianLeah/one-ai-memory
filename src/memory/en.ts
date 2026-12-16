/** The starter notes of a memory in English, with the words of src/layouts.ts. */

import type { Starter } from "../templates.ts";

export const en: Starter = {
  answerLanguage: "English",
  defaultRules: ["Answer in English. Why: it is my working language.", "Do not store sensitive data in the memory.", "Before proposing code, read the project's rules."],
  emptyRule: "- …  When: … Why: …",
  context: `# About me

- Name: {name}
- Work: {work}
- Answer language: {answerLanguage}

## Global rules

They apply to every assistant and every conversation. One rule per line: what to do, when it applies (if not everywhere), why.

{rules}

## Active projects

- None yet. Each project has its own file in \`projects/\`.

## Memory map

| What | Where |
|---|---|
| Who I am, global rules | \`context.md\` (only I edit it) |
| A project's goal, rules, decisions, status and next steps | \`projects/<name>.md\` (template: \`projects/_template.md\`) |
| Reusable technical lessons (problem, cause, fix) | \`lessons.md\`, with memory_append |
| Proposed global rules, waiting for my approval | \`proposals.md\`, with memory_append |
| Session notes | \`journal/YYYY-MM.md\`, with memory_append |
| Code rules (build, tests, conventions) | \`AGENTS.md\` in the project's repository, not here |

Each piece of information lives in one place: if it is already there, update it instead of repeating it.
`,
  proposals: `# Rule proposals

Assistants cannot change \`context.md\`: when a rule or a line should be added, changed or removed, they propose it here with memory_append, one proposal per change. I approve or discard them from the Proposals page of One AI Memory.

Format of each proposal:

- Rule: the new text (to add or change)
- Replaces: the current line, copied exactly (to change it); or Remove: the line to take away
- Where: \`context.md\` or the project's file
- Section: the heading it goes under (for example a group of the global rules)
- When: …
- Why: …

A rule is one line: with When and Why, at most 600 characters. Split a longer one into several proposals.
`,
  lessons: `# Lessons

Things learned while working that can help in other projects. They are added with memory_append; each one is short.

Format of each lesson:

- Problem: what happened
- When: tool, version, conditions
- Fix: what to do next time
- Proof: link, command with its output, or commit (if missing, write "to be checked")
`,
  projectTemplate: `# Project name

One line: what it is, for whom, and where it stands.

## Status

Where things stand (updated at the end of each session).

## Next steps

- [ ] …

## Goal

What it must do, and for whom.

## Project rules

They apply only when working on this project. One rule per line: what to do, when it applies, why.

- …  When: … Why: …

## Technologies

- …

## Decisions

- YYYY-MM-DD: what was decided and why. When a decision replaces an earlier one, say so instead of deleting the old one.
`,
};
