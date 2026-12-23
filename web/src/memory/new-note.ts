/** Where a note goes and what it starts with, for the dialogs that make and move notes. Pure: Node tests it. */

import { type Lang, type Layout, LAYOUTS } from "../../../src/layouts.ts";
import { slug } from "../../../src/text.ts";
import { monthAndYear } from "../time.ts";

/** A note's file name, without its ending, from what the owner calls it. */
export const fileName = (name: string): string => slug(name).slice(0, 80);

/** The folder a note is in: "projects/work/", or "" at the top. */
export const folderOf = (path: string): string => path.slice(0, path.lastIndexOf("/") + 1);

/** Every folder a note can go to, the top first. */
export const foldersOf = (files: Array<{ path: string }>): string[] =>
  [...new Set(["", ...files.map((file) => folderOf(file.path))])].sort((a, b) => a.localeCompare(b));

export type Place = "project" | "journal" | "root";

/** The path of a new note; empty while its name is not one for a file. `month`: the journal's, "2026-12". */
export function newNotePath(place: Place, name: string, month: string, layout: Layout): string {
  const file = place === "journal" ? month : fileName(name);
  return file && `${{ project: layout.projects, journal: layout.journal, root: "" }[place]}${file}.md`;
}

/** The first text of a new note, in the memory's language. `template`: the memory's own for projects. */
export function startingText({ place, name, month, lang, template }: { place: Place; name: string; month: string; lang: Lang; template?: string }): string {
  if (place === "journal") return `${LAYOUTS[lang].journalHeading.replace("{month}", monthAndYear(month, lang) ?? month)}\n\n`;
  const title = `# ${name.trim()}`;
  if (template === undefined) return `${title}\n\n`;
  return /^#\s+.*$/m.test(template) ? template.replace(/^#\s+.*$/m, () => title) : `${title}\n\n${template}`;
}
