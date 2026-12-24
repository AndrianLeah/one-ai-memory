/** How the notes are named and grouped in the library, in search and on Today, in the interface's language. No JSX: Node tests it. */

import type { MemoryEntry } from "../../src/api-types.ts";
import { CONTEXT_FILE } from "../../src/layouts.ts";
import { isArchived, isJournal, isLessons, isProject, isTemplate, PROJECT_FOLDERS } from "../../src/vocabulary.ts";
import { type MessageKey, t, tn } from "./i18n/translate.ts";
import { ago, monthOf } from "./time.ts";

/** Library groups: the fixed ones, then one per other folder ("folder:recipes"). */
export type Group = "pinned" | "projects" | "notebooks" | "other" | "archived" | `folder:${string}`;

/** What a note is: the page draws an icon for each. */
export type NoteKind = "archived" | "context" | "proposals" | "lessons" | "journal" | "template" | "project" | "note";

export interface Shown {
  title: string;
  sub: string;
  is: NoteKind;
  /** The kind in words: above the note's title. */
  kind: string;
  group: Group;
}

export interface LibraryGroup {
  id: Group;
  name: string;
  items: Array<{ file: MemoryEntry; shown: Shown }>;
}

const GROUP_NAMES: Record<Exclude<Group, `folder:${string}`>, MessageKey> = {
  pinned: "app.memory.group.pinned",
  projects: "app.memory.group.projects",
  notebooks: "app.memory.group.notebooks",
  other: "app.memory.group.other",
  archived: "app.memory.group.archived",
};

const isFolder = (group: Group): group is `folder:${string}` => group.startsWith("folder:");
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const groupName = (group: Group): string => (isFolder(group) ? capitalize(group.slice("folder:".length)) : t(GROUP_NAMES[group]));

/** How many notes there are and when one last changed: "8 note · aggiornata 2 ore fa". */
export function notesLine(files: readonly MemoryEntry[]): string {
  const last = files.reduce<string | null>((latest, { updated }) => (updated && (!latest || updated > latest) ? updated : latest), null);
  return [tn("app.library.notes", files.length), last && t("app.library.updated", { when: ago(last) })].filter(Boolean).join(" · ");
}

/** A note's name as the library shows it ("December journal"). */
export const libraryTitle = (file: MemoryEntry, proposalsFile: string): string => describeNote(file, 0, proposalsFile).title;

/** Everything the library says about a note. `proposals`: how many wait for the owner. */
export function describeNote(file: MemoryEntry, proposals: number, proposalsFile: string): Shown {
  const { path } = file;
  const name = path.split("/").pop()!.replace(/\.md$/i, "");
  const title = file.title ?? name;
  const updated = file.updated ? t("app.memory.updated", { when: ago(file.updated) }) : path;
  if (isArchived(path)) return { title, sub: updated, is: "archived", kind: t("app.memory.archivedKind"), group: "archived" };
  if (path === CONTEXT_FILE) {
    return {
      title: t("app.memory.context.title"),
      sub: file.protected ? t("app.memory.context.protected", { path }) : path,
      is: "context",
      kind: t("app.memory.context.kind"),
      group: "pinned",
    };
  }
  if (path === proposalsFile) {
    return {
      title: t("app.memory.proposals.title"),
      sub: proposals ? path : t("app.memory.proposals.none"),
      is: "proposals",
      kind: t("app.memory.proposals.kind"),
      group: "pinned",
    };
  }
  if (isLessons(path)) {
    return {
      title: t("app.memory.lessons.title"),
      sub: tn("app.memory.lessons.entries", file.entries),
      is: "lessons",
      kind: t("app.memory.notebook"),
      group: "notebooks",
    };
  }
  if (isJournal(path)) {
    const month = monthOf(name);
    const year = name.slice(0, 4);
    const thisYear = String(new Date().getFullYear());
    return {
      title: month ? t("app.memory.journal.title", { month: year !== thisYear ? `${month} ${year}` : month }) : title,
      sub: path,
      is: "journal",
      kind: t("app.memory.journal.kind"),
      group: "notebooks",
    };
  }
  if (isTemplate(path)) {
    return { title: t("app.memory.template.title"), sub: t("app.memory.template.sub"), is: "template", kind: t("app.memory.template.kind"), group: "other" };
  }
  if (isProject(path)) return { title, sub: file.status ?? updated, is: "project", kind: t("app.memory.project"), group: "projects" };
  const folder = path.includes("/") ? path.split("/")[0]! : "";
  return {
    title,
    sub: updated,
    is: "note",
    kind: folder ? capitalize(folder) : t("app.memory.note"),
    group: folder && !PROJECT_FOLDERS.includes(`${folder}/`) ? `folder:${folder}` : "other",
  };
}

/** The fixed groups first, then the owner's folders by name, then the other notes and the archive. */
const PLACES: Partial<Record<Group, number>> = { pinned: 0, projects: 1, notebooks: 2, other: 4, archived: 5 };
const placeOf = (group: Group) => PLACES[group] ?? 3;

export function groupNotes(files: MemoryEntry[], proposals: number, proposalsFile: string): LibraryGroup[] {
  const groups = new Map<Group, LibraryGroup["items"]>();
  for (const file of files) {
    const shown = describeNote(file, proposals, proposalsFile);
    groups.set(shown.group, [...(groups.get(shown.group) ?? []), { file, shown }]);
  }
  const byName = (a: string, b: string) => a.localeCompare(b);
  groups.get("pinned")?.sort((a, b) => Number(b.shown.is === "context") - Number(a.shown.is === "context"));
  groups.get("projects")?.sort((a, b) => byName(b.file.updated ?? "", a.file.updated ?? "") || byName(a.file.path, b.file.path));
  // The lessons, then the journals from the last month back.
  groups.get("notebooks")?.sort((a, b) => Number(b.shown.is === "lessons") - Number(a.shown.is === "lessons") || byName(b.file.path, a.file.path));
  return [...groups.keys()]
    .sort((a, b) => placeOf(a) - placeOf(b) || byName(a, b))
    .map((id) => ({ id, name: groupName(id), items: groups.get(id)! }));
}
