/**
 * What the owner is writing on a note's page: which form is open, the text in it, and whether that text needs a
 * draft. Decided here alone, with no React: useWriting (web/src/pages/memory/use-writing.ts) draws it.
 *
 * A form is known by the opening that made it: an answer that comes late can close, or move, only its own.
 * There is a draft exactly while there is unsaved text and no form on the page holds it; and when the owner may
 * reload the page to look at the note: after a refused save of the editor, or while a rule's form stays on a note
 * that is another one by now.
 */

import type { MemoryFile } from "../../../src/api-types.ts";
import type { Lang } from "../../../src/layouts.ts";
import { type Draft, draftOf, dropDraft, keepDraft, type TabStorage } from "./draft.ts";
import { type Editing, follow, hasChanges, refused, sameButTicks, saved, startEditing, typeInBox } from "./editing.ts";
import { asSent, hasRule, landed, placeOf, type RuleDraft, ruleChanged, sameWhole, startRule, withRuleAtEnd } from "./rule.ts";

export interface EditorForm {
  kind: "editor";
  id: number;
  /** It holds text that was left unsaved: the page says so. */
  restored: boolean;
}

export interface RuleForm {
  kind: "rule";
  id: number;
  restored: boolean;
  /** Where it is on the page (NoteEdit.editing). */
  place: string;
  /** The text of the note it is on, that the page shows while it is open. */
  file: MemoryFile;
}

/** Another object only when another form opens, or when this one goes on elsewhere: not at every key. */
export type Form = EditorForm | RuleForm;

/** Whether what the form asked for is on its way, and "again" when another save of the editor was asked for meanwhile. */
type Sending = "no" | "once" | "again";

type Open = { sending: Sending } & ({ form: EditorForm; editing: Editing; rule?: undefined } | { form: RuleForm; rule: RuleDraft; editing?: undefined });

export interface Writing {
  subscribe: (listener: () => void) => () => void;
  form: () => Form | null;
  /** The text of the form that is open, by its kind. */
  editing: () => Editing | null;
  rule: () => RuleDraft | null;
  unsaved: () => boolean;

  /** The page is there; the function it gives says that it went away. */
  enter: () => () => void;
  /** The note was read. */
  read: (file: MemoryFile, lang: Lang) => void;
  /** The note can't be read. Gives the rule that waits for it, once: the owner is to be told. */
  unread: () => RuleDraft | null;

  openEditor: (file: MemoryFile) => void;
  /** The editor was asked for, and has to wait: gives what opens it then, unless something else was opened or written meanwhile. */
  editorLater: () => (file: MemoryFile) => void;
  openRule: (place: string, file: MemoryFile) => void;
  /** `text`: as the box has it. */
  write: (id: number, text: Partial<Pick<Editing, "text" | "reason">> & Partial<Pick<RuleDraft, "rule" | "when" | "why">>) => void;
  /** Closes a form, if it is the one that is open. Says whether it was. */
  close: (id: number) => boolean;
  /** The owner gives up what is unsaved. */
  discard: () => void;

  /** What to send for a save of the editor. Null when nothing is: there is no change, and the editor closes, or a save is on its way, and `saved` says when to ask again. */
  save: (id: number) => Editing | null;
  /** `sent` is the note now. Whether all is saved (and the editor closed), or more was typed meanwhile: to be saved again, if that was asked for. */
  saved: (id: number, sent: string, version: string) => "all" | "more" | "again";
  /** A rule is saved, or deleted: until that is over its form stays where it is, whatever is read. False when one is on its way already. */
  sendRule: (id: number) => boolean;
  /** It didn't go; for the editor, `now` when the note is another one by now, null when it is gone. */
  notSaved: (id: number, now?: MemoryFile | null) => void;
  /** A rule was not saved: its note is `now` by now, without the rule as it was. Says whether its form still holds unsaved text. */
  ruleGone: (id: number, now: MemoryFile, lang: Lang) => boolean;
}

/** `edit`: a note that was just made, to open in the editor. */
export function createWriting({ path, edit, storage }: { path: string; edit: boolean; storage?: TabStorage }): Writing {
  const listeners = new Set<() => void>();
  let open: Open | null = null;
  /** What opens as soon as the note is read. */
  let waiting: Draft | "editor" | null = draftOf(path, storage) ?? (edit ? "editor" : null);
  let kept = waiting !== null && waiting !== "editor";
  let note: MemoryFile | null = null;
  let here = false;
  /** How many forms opened so far: the number of the last one. */
  let opened = 0;

  const editor = (editing: Editing, restored: boolean) => {
    open = { form: { kind: "editor", id: ++opened, restored }, editing, sending: "no" };
  };
  /** Opens a rule's text again, wherever there is a place for it: the note's own text, when there is none. */
  const again = (draft: RuleDraft, file: MemoryFile, lang: Lang, id = ++opened) => {
    const place = placeOf(landed(draft, file.content), file.content);
    if (place === null) return editor({ ...startEditing(file), text: withRuleAtEnd(file.content, draft, lang) }, true);
    const { rule, when, why } = draft;
    open = { form: { kind: "rule", id, restored: true, place, file }, rule: { ...startRule(place, file.content)!, rule, when, why }, sending: "no" };
  };
  /** The note is another one: an open form goes on in it, unless what its text is about is not there as it was. */
  const goOn = (file: MemoryFile) => {
    if (!open) return;
    if (open.editing) {
      open = { ...open, editing: follow(open.editing, file) };
      return;
    }
    if (open.sending !== "no") return;
    const { form } = open;
    const rule = landed(open.rule, file.content);
    const place = sameButTicks(form.file.content, file.content) ? form.place : sameWhole(rule, form, file.content);
    if (rule !== open.rule && hasRule(rule, file.content)) open = null; // all that was written is saved
    else if (form.file !== file && place !== null) open = { form: { ...form, place, file }, rule, sending: "no" };
  };

  const unsaved = () => (open ? (open.editing ? hasChanges(open.editing) : ruleChanged(open.rule)) : false);
  const draft = (): Draft | null => {
    if (waiting && waiting !== "editor") return waiting;
    if (!open || !unsaved()) return null;
    if (!open.editing) return here && open.form.file === note ? null : { path, rule: open.rule };
    // Opened again, it is refused again, and the owner told again: it doesn't say what they were told now.
    return here && open.editing.over === undefined ? null : { path, editing: { ...open.editing, over: undefined } };
  };
  const keep = () => {
    const left = draft();
    if (left) keepDraft(left, storage);
    else if (kept) dropDraft(path, storage);
    kept = left !== null;
  };
  const changed = () => {
    if (here) keep(); // a page that went away left its draft, and another one may be on it by now
    for (const listener of listeners) listener();
  };
  const isOpen = (id: number) => open?.form.id === id;

  if (waiting && waiting !== "editor" && waiting.editing) {
    editor(waiting.editing, true);
    waiting = null;
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    form: () => open?.form ?? null,
    editing: () => open?.editing ?? null,
    rule: () => open?.rule ?? null,
    unsaved,

    enter() {
      here = true;
      keep();
      return () => {
        here = false;
        keep();
      };
    },
    read(file, lang) {
      note = file;
      const next = waiting;
      waiting = null;
      if (next === "editor") editor(startEditing(file), false);
      else if (next?.rule && !hasRule(next.rule, file.content)) again(next.rule, file, lang);
      else goOn(file);
      changed();
    },
    unread() {
      if (!waiting || waiting === "editor" || !waiting.rule || waiting.told) return null;
      waiting = { ...waiting, told: true };
      changed();
      return waiting.rule;
    },

    openEditor(file) {
      editor(startEditing(file), false);
      if (note) goOn(note);
      changed();
    },
    editorLater() {
      const at = opened;
      return (file) => {
        if (opened !== at || unsaved()) return;
        editor(startEditing(file), false);
        changed();
      };
    },
    openRule(place, file) {
      const rule = startRule(place, file.content);
      if (rule) open = { form: { kind: "rule", id: ++opened, restored: false, place, file }, rule, sending: "no" };
      else editor(startEditing(file), false); // the page drew a rule that the text doesn't have
      if (note) goOn(note);
      changed();
    },
    write(id, text) {
      if (!open || !isOpen(id)) return;
      if (open.editing) {
        const { text: box, reason = open.editing.reason } = text;
        open = { ...open, editing: { ...(box === undefined ? open.editing : typeInBox(open.editing, box)), reason } };
      } else open = { ...open, rule: { ...open.rule, ...text } };
      changed();
    },
    close(id) {
      if (!isOpen(id)) return false;
      open = null;
      changed();
      return true;
    },
    discard() {
      open = null;
      changed();
    },

    save(id) {
      if (!open?.editing || !isOpen(id)) return null;
      const { editing, sending } = open;
      if (sending !== "no") open = { ...open, sending: "again" };
      else if (hasChanges(editing)) open = { ...open, sending: "once" };
      else open = null;
      changed();
      return sending === "no" && open ? editing : null;
    },
    saved(id, sent, version) {
      if (!open?.editing || !isOpen(id)) return "all";
      const asked = open.sending === "again";
      const editing = saved(open.editing, sent, version);
      open = hasChanges(editing) ? { ...open, editing, sending: "no" } : null;
      changed();
      return !open ? "all" : asked ? "again" : "more";
    },
    sendRule(id) {
      if (!open?.rule || !isOpen(id) || open.sending !== "no") return false;
      open = { ...open, rule: asSent(open.rule, open.form.file.content), sending: "once" };
      changed();
      return true;
    },
    notSaved(id, now) {
      if (!open || !isOpen(id)) return;
      if (open.editing) open = { ...open, editing: now === undefined ? open.editing : refused(open.editing, now), sending: "no" };
      else {
        open = { ...open, sending: "no" };
        if (note) goOn(note);
      }
      changed();
    },
    ruleGone(id, now, lang) {
      if (!open?.rule || !isOpen(id)) return false;
      note = now;
      // A deletion, with nothing written: the page shows the note as it is, and the owner looks.
      const kept = ruleChanged(open.rule);
      if (kept) again(open.rule, now, lang, id);
      else open = null;
      changed();
      return kept;
    },
  };
}
