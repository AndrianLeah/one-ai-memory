/** The files and folders only the owner changes, from Settings or the PROTECTED_PATHS variable. */

import { normalizePath, normalizePrefix } from "./guard.ts";
import { CONTEXT_FILE } from "./layouts.ts";
import { composed } from "./text.ts";

/** How protected entries and the paths they are checked against are compared: "Context.md" is context.md. */
export const protectedName = (path: string): string => composed(path).toLowerCase();

/** One protected entry: a file ("context.md") or a folder ending in "/" ("regole/"), lowercased. */
export function normalizeProtectedPath(entry: string): string {
  const trimmed = entry.trim();
  return protectedName(trimmed.endsWith("/") ? normalizePrefix(trimmed) : normalizePath(trimmed));
}

/** Parses PROTECTED_PATHS ("context.md, regole/"). Unset means context.md; an empty string disables protection. */
export function parseProtectedPaths(value: string | undefined): string[] {
  if (value === undefined) return [CONTEXT_FILE];
  return value
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      try {
        return normalizeProtectedPath(entry);
      } catch {
        // Fail closed and loudly: a typo must not silently remove a protection.
        throw new Error(`PROTECTED_PATHS contains an invalid entry: "${entry}".`);
      }
    });
}

export function isProtected(path: string, protectedPaths: readonly string[]): boolean {
  const name = protectedName(path);
  return protectedPaths.some((p) => (p.endsWith("/") ? name.startsWith(p) : name === p));
}
