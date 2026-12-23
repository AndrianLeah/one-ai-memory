/**
 * Names the owner gives connections after connecting them. The name chosen on
 * the consent page lives inside the connection's tokens and can't be rewritten
 * without signing in again, so a new name is kept here, keyed by the
 * connection's id, and wins wherever the name is shown or written into a
 * commit ("via: <name> · <client>"). Commits made before keep the old name.
 */

import { type AppKV, type CacheKV, forgetStored, readStored, writeStored } from "./kv.ts";

/** Same limit as the consent page. */
export const MAX_NAME = 40;

const key = (connectionId: string) => `connection-name:v1:${connectionId}`;

export async function readName(kv: CacheKV, connectionId: string | undefined): Promise<string | null> {
  if (!connectionId) return null;
  try {
    const value = (await readStored(kv, key(connectionId))) as { name?: unknown } | null;
    return typeof value?.name === "string" && value.name ? value.name : null;
  } catch {
    return null; // the original name still works
  }
}

export async function saveName(kv: AppKV, connectionId: string, name: string): Promise<void> {
  await writeStored(kv, key(connectionId), { name });
}

export async function forgetName(kv: AppKV, connectionId: string): Promise<void> {
  await forgetStored(kv, key(connectionId));
}
