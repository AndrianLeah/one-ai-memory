/**
 * Settings the owner changes from the web interface, kept in KV so they apply
 * at once, without a new deploy. Until they are saved once, the defaults come
 * from the PROTECTED_PATHS variable in wrangler.jsonc.
 */

import type { NoteSizeMode, SettingsChange } from "./api-types.ts";
import { MAX_FILE_BYTES, NOTE_LIMIT_DEFAULT, NOTE_LIMIT_MIN } from "./guard.ts";
import { HttpError } from "./errors.ts";
import { normalizeProtectedPath, parseProtectedPaths, protectedName } from "./protection.ts";
import { type AppKV, type CacheKV, readStored, writeStored } from "./kv.ts";

export interface Settings {
  /** Lowercased files ("context.md") and folders ("regole/") that only the owner changes. */
  protectedPaths: string[];
  /** Refuse writes that look like secrets or sensitive data, unless the user insists (allow_sensitive). */
  blockSensitive: boolean;
  /** Search by meaning too (src/semantic/): on until the owner turns it off. */
  semanticSearch: boolean;
  /** The size per note, in bytes: past it a note is listed under Needs care ("warn") or a write is refused ("refuse"). */
  noteSizeLimit: number;
  noteSizeMode: NoteSizeMode;
}

export interface LoadedSettings extends Settings {
  /** "saved": changed from the web interface; "default": from wrangler.jsonc. */
  source: "saved" | "default";
}

const KEY = "settings:v1";
const MAX_PROTECTED = 50;

const validLimit = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= NOTE_LIMIT_MIN && value <= MAX_FILE_BYTES;
const validMode = (value: unknown): value is NoteSizeMode => value === "warn" || value === "refuse";

/** A failed read is an error: the defaults would drop a protection the owner set, and saving them would lose the rest. */
export async function loadSettings(kv: CacheKV, protectedDefault: string | undefined): Promise<LoadedSettings> {
  const fallback: LoadedSettings = {
    protectedPaths: parseProtectedPaths(protectedDefault),
    blockSensitive: true,
    semanticSearch: true,
    noteSizeLimit: NOTE_LIMIT_DEFAULT,
    noteSizeMode: "warn",
    source: "default",
  };
  const saved = (await readStored(kv, KEY)) as Partial<Settings> | null;
  if (!saved || typeof saved !== "object") return fallback;
  return {
    protectedPaths: Array.isArray(saved.protectedPaths)
      ? saved.protectedPaths.filter((p): p is string => typeof p === "string")
      : fallback.protectedPaths,
    blockSensitive: saved.blockSensitive !== false,
    semanticSearch: saved.semanticSearch !== false,
    // Settings saved by an earlier version have neither: a warning at 16 KiB, as before.
    noteSizeLimit: validLimit(saved.noteSizeLimit) ? saved.noteSizeLimit : fallback.noteSizeLimit,
    noteSizeMode: validMode(saved.noteSizeMode) ? saved.noteSizeMode : fallback.noteSizeMode,
    source: "saved",
  };
}

/** What the interface sends: any setting, or entries to add to and take from the protected ones. Checked here. */
export type SettingsInput = { [K in keyof SettingsChange]?: unknown };

/**
 * The settings with a change, checked; what it leaves out stays as it is in `current`. `notes`: the
 * paths of the notes that are there, read only when an entry has a name new notes couldn't have.
 */
export async function changedSettings(input: SettingsInput, current: Settings, notes: () => Promise<readonly string[]>): Promise<Settings> {
  const wrong = (["blockSensitive", "semanticSearch"] as const).some((key) => input[key] !== undefined && typeof input[key] !== "boolean");
  if (wrong || (input.noteSizeMode !== undefined && !validMode(input.noteSizeMode))) throw new HttpError(400, "settingsInvalid");
  if (input.noteSizeLimit !== undefined && !validLimit(input.noteSizeLimit)) {
    throw new HttpError(400, "settingsNoteSize", { min: String(NOTE_LIMIT_MIN / 1024), max: String(Math.floor(MAX_FILE_BYTES / 1024)) });
  }
  const entriesOf = (entries: unknown) => protectedEntries(entries, current.protectedPaths, notes);
  const removed = new Set(await entriesOf(input.removeProtected));
  const listed = input.protectedPaths === undefined ? current.protectedPaths : await entriesOf(input.protectedPaths);
  const protectedPaths = [...new Set([...listed.filter((path) => !removed.has(path)), ...(await entriesOf(input.addProtected))])];
  if (protectedPaths.length > MAX_PROTECTED) throw new HttpError(400, "settingsTooMany", { max: String(MAX_PROTECTED) });
  return {
    protectedPaths,
    blockSensitive: typeof input.blockSensitive === "boolean" ? input.blockSensitive : current.blockSensitive,
    semanticSearch: typeof input.semanticSearch === "boolean" ? input.semanticSearch : current.semanticSearch,
    noteSizeLimit: validLimit(input.noteSizeLimit) ? input.noteSizeLimit : current.noteSizeLimit,
    noteSizeMode: validMode(input.noteSizeMode) ? input.noteSizeMode : current.noteSizeMode,
  };
}

export const saveSettings = (kv: AppKV, settings: Settings): Promise<void> => writeStored(kv, KEY, settings);

/**
 * A list of protected files and folders as the owner typed them, each checked; none when it is left out.
 * An entry already in the list, and the name of any note that is there, are always good ones.
 */
async function protectedEntries(input: unknown, current: readonly string[], notes: () => Promise<readonly string[]>): Promise<string[]> {
  if (input === undefined) return [];
  if (!Array.isArray(input) || !input.every((entry) => typeof entry === "string")) throw new HttpError(400, "settingsInvalid");
  const entries: string[] = [];
  for (const entry of input) {
    const name = protectedName(entry);
    try {
      entries.push(current.includes(name) ? name : normalizeProtectedPath(entry));
    } catch {
      if (!(await notes()).some((path) => protectedName(path) === name)) throw new HttpError(400, "settingsBadPath", { path: entry.slice(0, 200) });
      entries.push(name);
    }
  }
  return entries;
}
