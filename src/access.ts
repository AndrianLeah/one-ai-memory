/**
 * What the owner lets each connection do after connecting it. Never more than the
 * consent page granted: a connection approved as read-only can't be given writing
 * here, it connects again for that. Kept by the connection's id, like its name.
 *
 * - write: saves changes directly (protected files still go through proposals);
 * - propose: every change goes through proposals, which the owner approves;
 * - read: reads only.
 *
 * Folders narrow what the connection sees and changes: only notes under them
 * ("" stands for the notes outside any folder), plus context.md and the
 * proposals file, which every connection needs.
 */

import { normalizePrefix } from "./guard.ts";
import type { AccessMode } from "./api-types.ts";
import { type AppKV, type CacheKV, forgetStored, readStored, writeStored } from "./kv.ts";
import { composed } from "./text.ts";

export type { AccessMode };

export interface Access {
  mode: AccessMode;
  /** null: every note. */
  folders: string[] | null;
}

const MODES: readonly AccessMode[] = ["write", "propose", "read"];
const MAX_FOLDERS = 50;
const key = (connectionId: string) => `connection-access:v1:${connectionId}`;

/** Fails loudly: a connection must not get more than the owner set because the setting could not be read. */
export async function readAccess(kv: CacheKV, connectionId: string | undefined): Promise<Access | null> {
  if (!connectionId) return null;
  const value = (await readStored(kv, key(connectionId))) as Partial<Access> | null;
  if (!value) return null;
  return { mode: MODES.includes(value.mode as AccessMode) ? (value.mode as AccessMode) : "read", folders: Array.isArray(value.folders) ? value.folders : null };
}

export async function saveAccess(kv: AppKV, connectionId: string, access: Access): Promise<void> {
  await writeStored(kv, key(connectionId), access);
}

export async function forgetAccess(kv: AppKV, connectionId: string): Promise<void> {
  await forgetStored(kv, key(connectionId));
}

/** The mode a connection works in: what the owner chose, within what its consent granted. */
export function effectiveMode(grantedWrite: boolean, access: Access | null): AccessMode {
  if (!grantedWrite) return "read";
  return access?.mode ?? "write";
}

export function parseMode(input: unknown): AccessMode | null {
  return MODES.includes(input as AccessMode) ? (input as AccessMode) : null;
}

/** null for every note; otherwise folder prefixes ("projects/work/") and "" for the notes outside folders. */
export function parseFolders(input: unknown): string[] | null {
  if (input === null || input === undefined) return null;
  if (!Array.isArray(input) || input.length > MAX_FOLDERS) throw new Error("folders");
  const folders = input.map((entry) => {
    if (typeof entry !== "string") throw new Error("folders");
    return normalizePrefix(entry); // "" stays "": the notes outside folders
  });
  return [...new Set(folders)].sort((a, b) => a.localeCompare(b));
}

/** Whether a note is among the ones a connection sees. */
export function canSee(path: string, folders: readonly string[] | null | undefined, always: readonly string[]): boolean {
  if (!folders) return true;
  const name = composed(path);
  if (always.some((file) => composed(file) === name)) return true;
  return folders.some((folder) => (folder === "" ? !name.includes("/") : name.startsWith(folder)));
}
