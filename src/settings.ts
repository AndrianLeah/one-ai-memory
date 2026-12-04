/**
 * Settings the owner changes from the web interface, kept in KV so they apply
 * at once, without a new deploy. Until they are saved once, the defaults come
 * from the PROTECTED_PATHS variable in wrangler.jsonc.
 */

import { HttpError } from "./i18n.ts";
import type { AppKV, CacheKV } from "./store.ts";
import { normalizeProtectedPath, parseProtectedPaths } from "./tools.ts";

export interface Settings {
  /** Lowercased files ("context.md") and folders ("regole/") that only the owner changes. */
  protectedPaths: string[];
  /** Refuse writes that look like secrets or sensitive data, unless the user insists (allow_sensitive). */
  blockSensitive: boolean;
  /** Search by meaning too (src/semantic.ts): on until the owner turns it off. */
  semanticSearch: boolean;
}

export interface LoadedSettings extends Settings {
  /** "saved": changed from the web interface; "default": from wrangler.jsonc. */
  source: "saved" | "default";
}

const KEY = "settings:v1";
const MAX_PROTECTED = 50;

export async function loadSettings(kv: CacheKV | undefined, protectedDefault: string | undefined): Promise<LoadedSettings> {
  const fallback: LoadedSettings = {
    protectedPaths: parseProtectedPaths(protectedDefault),
    blockSensitive: true,
    semanticSearch: true,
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
    source: "saved",
  };
}

/** Validates and stores new settings; returns them as they will apply. */
export async function saveSettings(
  kv: AppKV,
  input: { protectedPaths?: unknown; blockSensitive?: unknown; semanticSearch?: unknown },
  current: Pick<Settings, "semanticSearch"> = { semanticSearch: true },
): Promise<Settings> {
  if (!Array.isArray(input.protectedPaths) || typeof input.blockSensitive !== "boolean") {
    throw new HttpError(400, "settingsInvalid");
  }
  if (input.semanticSearch !== undefined && typeof input.semanticSearch !== "boolean") throw new HttpError(400, "settingsInvalid");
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
  // An older page sends no semanticSearch: it stays as it was.
  const semanticSearch = typeof input.semanticSearch === "boolean" ? input.semanticSearch : current.semanticSearch;
  const settings: Settings = { protectedPaths, blockSensitive: input.blockSensitive, semanticSearch };
  await kv.put(KEY, JSON.stringify(settings));
  return settings;
}
