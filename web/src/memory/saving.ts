/** What the forms of a note's page ask of the server when the note is another one by now. The requests are given, so Node tests it. */

import type { MemoryFile } from "../../../src/api-types.ts";
import { ApiError } from "../api/client.ts";
import { type Editing, versionToSave } from "./editing.ts";
import type { NoteQueue } from "./queue.ts";
import { hasRule, landed, lineOf, type RuleDraft, sameRule, sameWhole } from "./rule.ts";
import type { Writing } from "./writing.ts";

/** Refused: the note is not the one the change was made on. It was read again. */
export class NoteChanged extends Error {
  override name = "NoteChanged";
  /** Null when the note is gone. */
  readonly now: MemoryFile | null;
  constructor(message: string, now: MemoryFile | null) {
    super(message);
    this.now = now;
  }
}

/** Reads the note now; null when it is gone. */
type Read = () => Promise<MemoryFile | null>;

const conflicts = (error: unknown): error is ApiError => error instanceof ApiError && error.conflict;

/** Saves the editor's text. `put` sends it as written on a version. */
export async function saveNote(editing: Editing, { put, read }: { put: (version: string) => Promise<{ version: string }>; read: Read }): Promise<{ version: string }> {
  try {
    return await put(versionToSave(editing));
  } catch (error) {
    if (!conflicts(error)) throw error;
    const now = await read();
    // An earlier save landed, and its answer got lost.
    if (now?.content === editing.text) return { version: now.version };
    throw new NoteChanged(error.message, now);
  }
}

/** Deletes the note as the editor knows it. One that somebody deleted meanwhile is as the owner wants it. */
export async function deleteNote(editing: Editing, { remove, read }: { remove: (version: string) => Promise<unknown>; read: Read }): Promise<true> {
  try {
    await remove(versionToSave(editing));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return true;
    if (!conflicts(error)) throw error;
    const now = await read();
    if (now) throw new NoteChanged(error.message, now);
  }
  return true;
}

/** A rule's change as POST /api/line takes it. */
export interface RuleRequest {
  path: string;
  version: string;
  op: "add" | "change" | "remove";
  line: number | null;
  group: string | null;
  rule: string;
  when: string;
  why: string;
}

/** The note as a rule's change left it. */
type RuleSaved = Pick<MemoryFile, "content" | "version">;

/**
 * Saves or deletes the rule of a form, and gives the note as it is then. In a note that changed meanwhile it goes where the same rule is by now,
 * and nothing else is touched; it is refused only when that rule, or its group, is not there as it was (for a
 * deletion, with what is under it).
 */
export async function saveRule(
  op: "save" | "remove",
  { place, file }: { place: string; file: MemoryFile },
  draft: RuleDraft,
  { post, read }: { post: (change: RuleRequest) => Promise<RuleSaved>; read: Read },
): Promise<RuleSaved> {
  const send = (where: string, { path, version }: MemoryFile) => {
    const line = lineOf(where);
    const { group, rule, when, why } = draft;
    return post({ path, version, op: op === "remove" ? "remove" : line === null ? "add" : "change", line, group, rule: rule.trim(), when: when.trim(), why: why.trim() });
  };
  try {
    return await send(place, file);
  } catch (error) {
    if (!conflicts(error)) throw error;
    const now = await read();
    if (!now) throw error;
    if (op === "save" && (draft.was === null || sameRule(draft, now.content) === null) && hasRule(draft, now.content)) return now;
    const rule = landed(draft, now.content);
    const there = op === "save" ? sameRule(rule, now.content) : sameWhole(rule, { place, file }, now.content);
    if (there === null) throw new NoteChanged(error.message, now);
    return await send(there, now);
  }
}

/**
 * Opens the editor on the note with all our own changes in it: written on the text from before one of them, its
 * text would undo it. While one is on its way it waits, then reads the note again, unless the owner opened
 * something else or wrote something meanwhile.
 */
export async function openEditor(file: MemoryFile, { writing, queue, read }: { writing: Writing; queue: NoteQueue; read: Read }): Promise<void> {
  const over = queue.behind(file.path, file.version);
  if (!over) return writing.openEditor(file);
  const open = writing.editorLater();
  await over;
  const now = await read();
  if (now) open(now);
}
