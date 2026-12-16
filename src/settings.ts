/**
 * Settings the owner changes from the web interface, kept in KV so they apply
 * at once, without a new deploy. Until they are saved once, the defaults come
 * from the PROTECTED_PATHS variable in wrangler.jsonc.
 */

import { MAX_FILE_BYTES, NOTE_LIMIT_DEFAULT, NOTE_LIMIT_MIN } from "./guard.ts";
import { HttpError } from "./i18n.ts";
import type { AppKV, CacheKV } from "./store.ts";
import { normalizeProtectedPath, parseProtectedPaths } from "./tools.ts";

export type NoteSizeMode = "warn" | "refuse";

export interface Settings {
  /** Lowercased files ("context.md") and folders ("regole/") that only the owner changes. */
  protectedPaths: string[];
  /** Refuse writes that look like secrets or sensitive data, unless the user insists (allow_sensitive). */
  blockSensitive: boolean;
  /** Search by meaning too (src/semantic.ts): on until the owner turns it off. */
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

export async function loadSettings(kv: CacheKV | undefined, protectedDefault: string | undefined): Promise<LoadedSettings> {
  const fallback: LoadedSettings = {
    protectedPaths: parseProtectedPaths(protectedDefault),
    blockSensitive: true,
    semanticSearch: true,
    noteSizeLimit: NOTE_LIMIT_DEFAULT,
    noteSizeMode: "warn",
    source: "default",
  };
  if (!kv) return fallback;
  let saved: Partial<Settings> | null;
  try {
    saved = (await kv.get(KEY, "json")) as Partial<Settings> | null;
  } catch {
    return fallback; // fail closed: an unreadable entry never removes a protection
  }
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

/** Validates and stores new settings; returns them as they will apply. */
export async function saveSettings(
  kv: AppKV,
  input: { protectedPaths?: unknown; blockSensitive?: unknown; semanticSearch?: unknown; noteSizeLimit?: unknown; noteSizeMode?: unknown },
  current: Pick<Settings, "semanticSearch" | "noteSizeLimit" | "noteSizeMode"> = {
    semanticSearch: true,
    noteSizeLimit: NOTE_LIMIT_DEFAULT,
    noteSizeMode: "warn",
  },
): Promise<Settings> {
  if (!Array.isArray(input.protectedPaths) || typeof input.blockSensitive !== "boolean") {
    throw new HttpError(400, "settingsInvalid");
  }
  if (input.semanticSearch !== undefined && typeof input.semanticSearch !== "boolean") throw new HttpError(400, "settingsInvalid");
  if (input.noteSizeMode !== undefined && !validMode(input.noteSizeMode)) throw new HttpError(400, "settingsInvalid");
  if (input.noteSizeLimit !== undefined && !validLimit(input.noteSizeLimit)) {
    throw new HttpError(400, "settingsNoteSize", { min: String(NOTE_LIMIT_MIN / 1024), max: String(Math.floor(MAX_FILE_BYTES / 1024)) });
  }
  if (input.protectedPaths.length > MAX_PROTECTED) throw new HttpError(400, "settingsTooMany", { max: String(MAX_PROTECTED) });
  const protectedPaths = [
    ...new Set(
      input.protectedPaths.map((entry) => {
        if (typeof entry !== "string") throw new HttpError(400, "settingsInvalid");
        try {
          return normalizeProtectedPath(entry);
        } catch {
          throw new HttpError(400, "settingsBadPath", { path: entry.slice(0, 200) });
        }
      }),
    ),
  ];
  // An older page sends neither search by meaning nor the note size: they stay as they were.
  const settings: Settings = {
    protectedPaths,
    blockSensitive: input.blockSensitive,
    semanticSearch: typeof input.semanticSearch === "boolean" ? input.semanticSearch : current.semanticSearch,
    noteSizeLimit: validLimit(input.noteSizeLimit) ? input.noteSizeLimit : current.noteSizeLimit,
    noteSizeMode: validMode(input.noteSizeMode) ? input.noteSizeMode : current.noteSizeMode,
  };
  await kv.put(KEY, JSON.stringify(settings));
  return settings;
}
