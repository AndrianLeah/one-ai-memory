/** What a connection may do and which notes it sees, as the form holds it and as the server keeps it. No React here. */

import type { Connection } from "../../api/index.ts";

/** The form: `folders` keeps its ticks while "All" is chosen. */
export interface Access {
  mode: Connection["mode"];
  some: boolean;
  folders: string[];
}

export const accessOf = ({ mode, folders }: Pick<Connection, "mode" | "folders">): Access => ({ mode, some: folders !== null, folders: folders ?? [] });

/** What the server keeps of it. */
export const savedAs = ({ mode, some, folders }: Access): Pick<Connection, "mode" | "folders"> => ({ mode, folders: some ? folders : null });

/** Whether saving `a` over `b` would change nothing: the order of the folders doesn't count, nor do ticks behind "All". */
export const sameAccess = (a: Access, b: Access): boolean =>
  a.mode === b.mode && a.some === b.some && (!a.some || (a.folders.length === b.folders.length && a.folders.every((folder) => b.folders.includes(folder))));
