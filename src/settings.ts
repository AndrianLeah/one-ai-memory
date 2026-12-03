/**
 * Settings the owner changes from the web interface, kept in KV so they apply
 * at once, without a new deploy. Until they are saved once, the defaults come
 * from the PROTECTED_PATHS variable in wrangler.jsonc.
 */

import { MemoryError } from "./guard.ts";
import type { AppKV, CacheKV } from "./store.ts";
import { normalizeProtectedPath, parseProtectedPaths } from "./tools.ts";

export interface Settings {
  /** Lowercased files ("context.md") and folders ("regole/") that only the owner changes. */
  protectedPaths: string[];
  /** Refuse writes that look like secrets or sensitive data, unless the user insists (allow_sensitive). */
  blockSensitive: boolean;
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
    source: "saved",
  };
}

/** Validates and stores new settings; returns them as they will apply. */
export async function saveSettings(kv: AppKV, input: { protectedPaths?: unknown; blockSensitive?: unknown }): Promise<Settings> {
  if (!Array.isArray(input.protectedPaths) || typeof input.blockSensitive !== "boolean") {
    throw new MemoryError("Impostazioni non valide.");
  }
  if (input.protectedPaths.length > MAX_PROTECTED) throw new MemoryError(`Al massimo ${MAX_PROTECTED} percorsi protetti.`);
  const protectedPaths = [
    ...new Set(
      input.protectedPaths.map((entry) => {
        if (typeof entry !== "string") throw new MemoryError("Percorso protetto non valido.");
        try {
          return normalizeProtectedPath(entry);
        } catch {
          throw new MemoryError(`Percorso non valido: "${entry}". Usa per esempio context.md oppure regole/.`);
        }
      }),
    ),
  ];
  const settings: Settings = { protectedPaths, blockSensitive: input.blockSensitive };
  await kv.put(KEY, JSON.stringify(settings));
  return settings;
}
