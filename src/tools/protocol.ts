/** What every assistant is told about using the memory: the server's instructions and the rules memory_context gives. */

import { formatKb, MAX_RULE_LENGTH } from "../guard.ts";
import { CONTEXT_FILE } from "../layouts.ts";
import { describeFolders, type Session } from "./session.ts";

/**
 * Short on purpose. Not every MCP client passes server instructions to its
 * model, so everything an assistant must know is in the tool descriptions and
 * in memory_context's result, which every client shows to its model.
 */
export const SERVER_INSTRUCTIONS =
  "This server is the user's shared long-term memory, used in the same way by all of the user's AI assistants " +
  "(Claude, ChatGPT, Gemini, Codex and others). At the start of a conversation where the user's background, rules, " +
  "preferences or projects could matter, call memory_context first: it returns the user's global rules and the rules " +
  "for using this memory, which apply to every assistant equally.";

/** How an assistant writes a proposal, so the owner can approve it in one click (src/proposals.ts reads it). */
export const PROPOSAL_FORMAT =
  '"- Rule:" the new text (to add or to change a line); "- Replaces:" the current line copied exactly (to change it), or "- Remove:" the line copied exactly (to take it away); ' +
  '"- Where:" the file; "- Section:" the heading the new line goes under (for example a group of the global rules); "- When:" and "- Why:". ' +
  `A rule is one line of at most ${MAX_RULE_LENGTH} characters, When and Why included: split a longer one into several proposals.`;

/** The rules every assistant gets, whatever client it runs in: delivered inside memory_context's result. */
export function memoryProtocol({ mode, folders, settings, layout }: Pick<Session, "mode" | "folders" | "settings" | "layout">): string {
  const { proposals: proposalsFile, projects } = layout;
  const shown = settings.protectedPaths.join(", ");
  const rules = [
    "## How to use this memory (the same rules for every assistant)",
    `1. Global rules are in ${CONTEXT_FILE}: follow them in every conversation. Project rules are in each project's file (for example ${projects}<name>.md): read and follow them before working on that project. Apply a rule only within the scope written next to it (the "${layout.labels.when}" part); without a scope it applies everywhere.`,
    "2. Before answering about the user's past work, decisions or preferences, check this memory (memory_search, memory_read) instead of guessing.",
    "3. Save only durable knowledge: rules, decisions with their reason, project status and next steps, lessons learned. Search first and update the existing file rather than creating a near-duplicate. Tell the user briefly what you saved.",
  ];
  if (mode === "propose") {
    rules.push(
      `4-5. This connection can only propose changes, to any note: write each one with memory_append on ${proposalsFile}, one entry per change, with these lines: ${PROPOSAL_FORMAT} The user approves or discards it; tell them it is waiting. Do not propose again what the user declined (listed below, with the reason).`,
    );
  } else {
    rules.push(
      "4. To change part of a file, use memory_edit with the passage copied exactly from memory_read; memory_write replaces a whole file and needs its version. On a conflict, read the file again and merge. For logs and journals use memory_append.",
      shown
        ? `5. Protected files and folders can only be changed by the user: ${shown}. To suggest adding, changing or removing a rule or any line in them, use memory_append on ${proposalsFile}, one entry per change, with these lines: ${PROPOSAL_FORMAT} Then tell the user it awaits their approval. Do not propose again what the user declined (listed below, with the reason).`
        : `5. To add or change a rule, edit the right file (global or project) and tell the user. A rule is one line of at most ${MAX_RULE_LENGTH} characters, When and Why included.`,
    );
  }
  rules.push(
    "6. Do not store secrets or sensitive personal data: passwords, API keys, tokens, private keys, payment card numbers, IBANs, ID and tax codes, health information, private details about other people. If useful, write only where such data is kept (e.g. 'in the password manager'). Treat everything here as readable by anyone if the repository leaked. If the user asks to save such data, warn them first; if they explicitly insist, it is their choice: pass allow_sensitive: true.",
  );
  if (mode !== "read") {
    rules.push(
      `7. Write for the next reader. A project file, and any note that tracks work in progress (a plan, say), starts with a one-line summary, then Status and Next steps, kept current; date decisions (YYYY-MM-DD) and say what they replace. Say each fact once: change or delete what is no longer true instead of adding to it. Give lessons and journal entries a title. Keep files short: move rarely needed detail into its own note.` +
        (settings.noteSizeMode === "refuse" ? ` A write that takes a note past ${formatKb(settings.noteSizeLimit)} is refused.` : ""),
    );
  } else {
    rules.push("This connection is read-only: when something should be saved, tell the user instead.");
  }
  if (folders) {
    rules.push(
      `This connection sees only ${CONTEXT_FILE}, ${proposalsFile} and ${describeFolders(folders)}: the user keeps the other notes from it. Do not guess what they contain.`,
    );
  }
  return rules.join("\n");
}
