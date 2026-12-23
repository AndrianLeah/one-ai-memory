/** The tools that change the memory: only for connections approved with write access. */

import { commitMessage, sensitiveTrailer } from "../commits.ts";
import { ConflictError, MemoryError } from "../errors.ts";
import { ownerAuthor } from "../github.ts";
import { assertNoSecret, assertNoteLimit, assertSize, checkSensitive, MAX_RULE_LENGTH } from "../guard.ts";
import { CONTEXT_FILE } from "../layouts.ts";
import { formatRule, parseProposals, unreadable } from "../proposals.ts";
import { isProtected } from "../protection.ts";
import type { CommitOptions } from "../store.ts";
import { oneLine, singleLine } from "../text.ts";
import { PROPOSAL_FORMAT } from "./protocol.ts";
import { SCHEMAS } from "./schemas.ts";
import { describeFolders } from "./session.ts";
import { run, short, type Toolbox } from "./toolbox.ts";

/** What saving something that looks sensitive leaves in the commit and in the reply. */
interface LetThrough {
  trailer: string;
  note: string;
}

export function registerWriteTools(toolbox: Toolbox): void {
  const { server, store, session, visible, pathOf, notFound } = toolbox;
  const { mode, settings, layout } = session;
  const proposalsFile = layout.proposals;
  const author = ownerAuthor({ githubId: session.githubId, login: session.login }, oneLine(session.label, 60) || "AI assistant");
  const commitOf = (reason: string, sensitive: LetThrough | null = null): CommitOptions => ({
    message: commitMessage(reason, { label: session.label, client: session.clientName }, sensitive?.trailer),
    author,
  });

  /** Runs the sensitive-data check; describes a let-through for the commit and the reply, if any. */
  const sensitiveCheck = (parts: ReadonlyArray<readonly [string, string]>, allow: boolean | undefined): LetThrough | null => {
    const kind = checkSensitive(parts, allow === true || !settings.blockSensitive);
    if (!kind) return null;
    return allow === true
      ? { trailer: sensitiveTrailer.byAssistant(kind), note: ` · saved despite the sensitive-data check (${kind}), as the user asked` }
      : { trailer: sensitiveTrailer.disabled(kind), note: ` · it seems to contain ${kind}: the user turned the sensitive-data check off` };
  };

  // Repeated in every write tool's description: every client shows tool descriptions to its model,
  // even when it never called memory_context. The server also enforces what can be detected.
  const PROTECTED_NOTE =
    ` Write short, durable facts; give each rule its scope (when it applies) and reason, on one line of at most ${MAX_RULE_LENGTH} characters.` +
    " Never include secrets or sensitive personal data (passwords, keys, tokens, card numbers, IBANs, ID or tax codes," +
    " health information, private details about other people): this memory must be safe even if it leaked." +
    " Only if the user explicitly insists after your warning, set allow_sensitive." +
    ` Protected files (${settings.protectedPaths.join(", ") || "none"}) can only be changed by the user: suggest adding, changing or removing a line with memory_append on ${proposalsFile}.`;

  /** The owner's size per note, when Settings refuses past it: context.md has its own limit, and proposals always get through. */
  const checkNoteLimit = (path: string, content: string, before: string | undefined) => {
    if (settings.noteSizeMode === "refuse" && path !== CONTEXT_FILE && path !== proposalsFile) assertNoteLimit(path, content, before, settings.noteSizeLimit);
  };

  /** A proposal the owner couldn't decide on, or whose rule can't fit on one line, is refused while the assistant can still fix it. */
  const checkProposal = async (block: string) => {
    const problem = await unreadable(block);
    if (problem) throw new MemoryError(`Refused: ${problem} The lines of an entry: ${PROPOSAL_FORMAT}`);
    for (const proposal of await parseProposals(block)) {
      if (proposal.kind === "remove") continue;
      const length = singleLine(formatRule(proposal, layout.lang)).length;
      if (length > MAX_RULE_LENGTH) {
        throw new MemoryError(
          `Refused: the rule "${oneLine(proposal.rule, 60)}" would be ${length} characters with its When and Why; a rule is one line of at most ${MAX_RULE_LENGTH}. ` +
            "Shorten it, or split it into several proposals, one entry each.",
        );
      }
    }
  };

  /** Enforced here, in the server, so it holds the same way for every client. */
  const assertWritable = (path: string, appending = false) => {
    if (!visible(path)) {
      throw new MemoryError(`"${path}" is outside the notes this connection can use (${describeFolders(session.folders ?? [])}). Do not try to change it another way.`);
    }
    if (mode === "propose" && !(appending && path === proposalsFile)) {
      throw new MemoryError(
        `This connection can only propose changes. Use memory_append on ${proposalsFile}, one entry per change: ${PROPOSAL_FORMAT} ` +
          "Then tell the user it awaits their approval.",
      );
    }
    if (isProtected(path, settings.protectedPaths)) {
      throw new MemoryError(
        `"${path}" is protected: only the user can change it. Do not try to change it another way. ` +
          `To suggest the change, use memory_append on ${proposalsFile}, one entry per change: ${PROPOSAL_FORMAT} ` +
          "Then tell the user it awaits their approval.",
      );
    }
  };

  // A propose-only connection changes notes only through proposals (memory_append below).
  if (mode === "write") {
    server.registerTool(
      "memory_write",
      {
        title: "Create or replace a memory file",
        description:
          "Creates a new file, or replaces an existing one with new full content. To replace a file you must pass the version you got from memory_read, so you never overwrite a change made by another assistant. Prefer updating an existing file over creating a near-duplicate." +
          PROTECTED_NOTE,
        inputSchema: SCHEMAS.write,
        annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
      },
      ({ path, content, reason, version, allow_sensitive }) =>
        run(async () => {
          const normalized = await pathOf(path);
          assertWritable(normalized);
          assertSize(content);
          const overridden = sensitiveCheck([["content", content], ["reason", reason]], allow_sensitive);
          const existing = await store.read(normalized);
          if (existing && !version) {
            throw new ConflictError(`"${normalized}" already exists. Read it with memory_read, then pass its version, or use memory_append.`);
          }
          if (existing && version && existing.version !== version) {
            throw new ConflictError(`"${normalized}" changed since you read it. Read it again, merge your change and retry with the new version.`);
          }
          if (!existing && version) {
            throw new ConflictError(`"${normalized}" no longer exists (it may have been deleted or moved). Omit the version to create it again.`);
          }
          if (existing && existing.content === content) return `No change: "${normalized}" already has this content.`;
          checkNoteLimit(normalized, content, existing?.content);
          const result = await store.put(normalized, content, { version, ...commitOf(reason, overridden) });
          return `${existing ? "Updated" : "Created"} ${normalized} · version ${result.version} · commit ${short(result.commit)}${overridden?.note ?? ""}`;
        }),
    );

    server.registerTool(
      "memory_edit",
      {
        title: "Edit part of a memory file",
        description:
          "Replaces one passage of a file and keeps the rest as it is: copy old_text exactly from memory_read, with enough around it to appear only once; an empty new_text deletes the passage. Prefer it to memory_write for any change smaller than the whole file." +
          PROTECTED_NOTE,
        inputSchema: SCHEMAS.edit,
        annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
      },
      ({ path, old_text, new_text, reason, version, allow_sensitive }) =>
        run(async () => {
          const normalized = await pathOf(path);
          assertWritable(normalized);
          const existing = await store.read(normalized);
          if (!existing) return notFound(normalized);
          if (version && existing.version !== version) {
            throw new ConflictError(`"${normalized}" changed since you read it. Read it again and retry.`);
          }
          // A file saved with Windows line endings still matches a passage copied with plain ones.
          const crlf = existing.content.includes("\r\n") && !old_text.includes("\r\n");
          const from = crlf ? old_text.replace(/\n/g, "\r\n") : old_text;
          const to = crlf ? new_text.replace(/\r?\n/g, "\r\n") : new_text;
          const count = existing.content.split(from).length - 1;
          if (count === 0) throw new MemoryError(`old_text is not in "${normalized}". Read the file again with memory_read and copy the passage exactly.`);
          if (count > 1) throw new MemoryError(`old_text appears ${count} times in "${normalized}": include more of the text around it, so it appears once.`);
          const at = existing.content.indexOf(from);
          const content = existing.content.slice(0, at) + to + existing.content.slice(at + from.length);
          if (content === existing.content) return `No change: "${normalized}" already has this text.`;
          // The lines as they will be saved: a passage can complete one ("Password: " and the word after it).
          // The line after a passage of whole lines is as it was.
          const end = at + to.length;
          const lineEnd = !end || content[end - 1] === "\n" ? end : content.indexOf("\n", end);
          const edited = content.slice(content.lastIndexOf("\n", at - 1) + 1, lineEnd < 0 ? undefined : lineEnd);
          const overridden = sensitiveCheck([["new_text", edited], ["reason", reason]], allow_sensitive);
          assertSize(content);
          checkNoteLimit(normalized, content, existing.content);
          const result = await store.put(normalized, content, { version: existing.version, ...commitOf(reason, overridden) });
          return `Edited ${normalized} · version ${result.version} · commit ${short(result.commit)}${overridden?.note ?? ""}`;
        }),
    );
  }

  server.registerTool(
    "memory_append",
    {
      title: "Append to a memory file",
      description:
        "Adds text at the end of a file, creating it if needed, without having to read it first. Best for logs: lessons learned, journal, session notes, rule proposals. By default the entry gets a heading with today's date and this connection's name." +
        PROTECTED_NOTE,
      inputSchema: SCHEMAS.append,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    ({ path, text, reason, title, dated, allow_sensitive }) =>
      run(async () => {
        const normalized = await pathOf(path);
        assertWritable(normalized, true);
        const overridden = sensitiveCheck([["title", title ?? ""], ["text", text], ["reason", reason]], allow_sensitive);
        const date = new Date().toISOString().slice(0, 10);
        const heading = [title && oneLine(title, 100), date, oneLine(session.label, 60)].filter(Boolean).join(" · ");
        // A proposal without its heading would become part of the one above.
        const block = dated === false && normalized !== proposalsFile ? text.trim() : `### ${heading}\n\n${text.trim()}`;
        if (normalized === proposalsFile) await checkProposal(block);
        const result = await store.append(normalized, block, {
          ...commitOf(reason, overridden),
          check: (next, before) => checkNoteLimit(normalized, next, before),
        });
        return `${result.created ? "Created" : "Appended to"} ${normalized} · version ${result.version} · commit ${short(result.commit)}${overridden?.note ?? ""}`;
      }),
  );

  if (mode !== "write") return;

  server.registerTool(
    "memory_delete",
    {
      title: "Delete a memory file",
      description:
        "Deletes a file (it stays recoverable in the repository's git history). Pass the version from memory_read. Use it for obsolete or duplicate files, after moving their content elsewhere." +
        PROTECTED_NOTE,
      inputSchema: SCHEMAS.remove,
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    ({ path, version, reason }) =>
      run(async () => {
        const normalized = await pathOf(path);
        assertWritable(normalized);
        assertNoSecret(reason, "reason");
        const existing = await store.read(normalized);
        if (!existing) return notFound(normalized);
        if (existing.version !== version) {
          throw new ConflictError(`"${normalized}" changed since you read it. Read it again before deleting it.`);
        }
        const result = await store.remove(normalized, { version, ...commitOf(reason) });
        return `Deleted ${normalized} · commit ${short(result.commit)} (recoverable from git history)`;
      }),
  );
}
