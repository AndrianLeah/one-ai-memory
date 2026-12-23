/** The folders a connection sees. No React here: Node tests it. */

import { t } from "../../i18n/translate.ts";

/** What stands for the notes outside any folder. */
export const OUTSIDE = "";

export interface FolderChoice {
  folder: string;
  /** The connection sees it, but the memory has no such folder now. */
  gone: boolean;
}

/**
 * What can be ticked: the notes outside folders, every folder of the memory at every depth ("projects/",
 * "projects/work/"), and those the connection already sees, even renamed or emptied since: hidden, they
 * would stay granted with no way to take them away. `paths` is undefined while the memory loads.
 */
export function folderChoices(paths: readonly string[] | undefined, granted: readonly string[]): FolderChoice[] {
  const existing = new Set<string>();
  for (const path of paths ?? []) {
    const parts = path.split("/").slice(0, -1);
    parts.forEach((_, i) => existing.add(`${parts.slice(0, i + 1).join("/")}/`));
  }
  const folders = [...new Set([...existing, ...granted])].filter((folder) => folder !== OUTSIDE).sort((a, b) => a.localeCompare(b));
  return [{ folder: OUTSIDE, gone: false }, ...folders.map((folder) => ({ folder, gone: !!paths && !existing.has(folder) }))];
}

/** The folders in a connection's line on the page. */
export function foldersLabel(folders: readonly string[]): string {
  if (!folders.length) return t("app.access.nothingElse");
  return folders.map((folder) => (folder === OUTSIDE ? t("app.access.outside") : folder)).join(", ");
}
