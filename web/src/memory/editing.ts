/** The text being written in a note's editor, and what each event makes of it. Pure: Node tests it. */

import type { MemoryFile } from "../../../src/api-types.ts";
import { unticked } from "../../../src/sections.ts";
import { eolOf, splitLines } from "../../../src/text.ts";

export interface Editing {
  /** The note this text started from. Its content and its version go together, or a save would undo a change nobody saw. */
  base: MemoryFile;
  text: string;
  /** Why it changes, for the history. */
  reason: string;
  /** A save was refused, the note being another one by now, and the owner was told: the version the next one takes the place of. Empty when the note is gone, and a save makes it again. */
  over?: string;
}

export const startEditing = (file: MemoryFile): Editing => ({ base: file, text: file.content, reason: "" });

/** The text as the page's box has it. A box knows only "\n", and moves the caret when it is given anything else than what it has. */
export const textInBox = ({ text }: Editing): string => text.replaceAll("\r\n", "\n");

/** The text goes on as it is in the box now, with the note's own line endings. */
export const typeInBox = (editing: Editing, box: string): Editing => ({ ...editing, text: splitLines(box).join(eolOf(editing.base.content)) });

export const hasChanges = ({ base, text }: Editing): boolean => text !== base.content;

/** The version a save says it was written on. */
export const versionToSave = ({ base, over }: Editing): string => over ?? base.version;

/**
 * The note was read again. An editor nobody wrote in goes on from it, and so does one that says what the note
 * says by now; one with other changes stays on the text they were made to, and the server says so if the note
 * is not that one any more.
 */
export function follow(editing: Editing, file: MemoryFile): Editing {
  const { base, text, reason, over } = editing;
  if (hasChanges(editing) && text !== file.content) return editing;
  return file.version === base.version && text === file.content && over === undefined ? editing : { base: file, text: file.content, reason };
}

/** `sent` is the note now, at `version`: what was typed since is still to be saved. */
export const saved = ({ base, text, reason }: Editing, sent: string, version: string): Editing => ({ base: { ...base, content: sent, version }, text, reason });

/** A save was refused: the note is `now` by now, or gone. Only from here a save can take the place of what the owner didn't start from. */
export const refused = (editing: Editing, now: MemoryFile | null): Editing =>
  hasChanges(editing) ? { ...editing, over: now?.version ?? "" } : now ? follow(editing, now) : editing;

/** Whether two texts of a note differ only in which steps are ticked: every line is where it was, so an open form can go on from the new one. */
export const sameButTicks = (a: string, b: string): boolean => unticked(a) === unticked(b);
