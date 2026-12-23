/**
 * Ready-made requests an app can offer as commands (Claude shows them as slash commands):
 * the routines that keep the memory useful, the same for every assistant.
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CONTEXT_FILE } from "../layouts.ts";
import { oneLine, slug } from "../text.ts";
import type { MemoryLayout } from "../vocabulary.ts";
import { PROMPT_ARGS } from "./schemas.ts";

const ask = (text: string) => ({ messages: [{ role: "user" as const, content: { type: "text" as const, text } }] });

export function registerPrompts(server: McpServer, { projects, lessons, journal, projectTemplate, proposals, archive }: MemoryLayout): void {
  server.registerPrompt(
    "wrap_up_session",
    {
      title: "Wrap up the session",
      description: "Saves what this conversation changed: the project's status, next steps and decisions, lessons learned, a journal entry.",
      argsSchema: PROMPT_ARGS.wrapUp,
    },
    ({ project }) =>
      ask(
        [
          "Wrap up this session in the shared memory (call memory_context first if you have not yet).",
          `1. In the project's note (${projects}<name>.md${project ? `; the project: ${oneLine(project, 100)}` : ""}), update Status (where things stand now, in a line or two), Next steps (tick what is done, add what comes next) and Decisions (YYYY-MM-DD: what was decided and why, saying what it replaces). Use memory_edit for each change.`,
          `2. For anything learned that will help in other projects, add an entry to ${lessons} with memory_append and a title: Problem, When, Fix, Proof.`,
          `3. Add a short entry to this month's journal (${journal}YYYY-MM.md) with memory_append and a title: what was done, what is still open.`,
          `4. If a rule in a protected file should be added, changed or removed, propose it in ${proposals}.`,
          "Save only durable facts, and nothing sensitive. Then tell me in three short lines what you saved and where.",
        ].join("\n"),
      ),
  );

  server.registerPrompt(
    "start_project",
    {
      title: "Start a project",
      description: "Creates a project note from the template, filled in with what is known so far.",
      argsSchema: PROMPT_ARGS.startProject,
    },
    ({ name, summary }) => {
      const title = oneLine(name, 100);
      return ask(
        [
          `Start a new project note for "${title}" in the shared memory.`,
          `1. Read the template with memory_read ("${projectTemplate}") and search the memory (memory_search) for anything already written about it.`,
          `2. Create ${projects}${slug(title).slice(0, 80) || "project"}.md with memory_write, following the template: a one-line summary under the title${summary ? ` (${oneLine(summary, 200)})` : ""}, then Status, Next steps and Goal with what you know from this conversation. Leave out what you do not know instead of inventing it.`,
          `3. ${CONTEXT_FILE} lists the active projects and only I can change it: propose adding "${title}" in ${proposals} (Section: the active projects).`,
          "Then show me the note's path and its first lines.",
        ].join("\n"),
      );
    },
  );

  server.registerPrompt(
    "tidy_memory",
    {
      title: "Tidy the memory",
      description: "Fixes what the memory's health check finds, merges duplicates, removes what is no longer true and archives finished notes, asking before moving or deleting files.",
    },
    () =>
      ask(
        [
          `Tidy the shared memory, carefully. Start with memory_context: its "Needs care" list says where to begin; then read the largest notes.`,
          "- Merge near-duplicates: keep each fact in one place and point the others to it.",
          "- Remove facts that are no longer true (git keeps them); keep decisions, marking the ones that were replaced.",
          "- Make each project and plan note start with a one-line summary, then Status and Next steps.",
          "- Move long, rarely needed detail into a note of its own, linked from where it was.",
          `- Archive finished projects and plans: write each one under ${archive} with memory_write, delete the original with memory_delete, and fix the links to it.`,
          '- Give untitled lessons and journal entries a title: "### <title> · <date> · <who>".',
          `Use memory_edit for each change, with a clear reason; for protected files, write proposals in ${proposals} instead. Ask me before archiving or deleting any file. At the end, list what you changed, note by note, and what you left for me to decide.`,
        ].join("\n"),
      ),
  );
}
