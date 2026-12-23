/** The parts of Cloudflare's KVNamespace the server uses, so tests can pass a Map-backed one. */

import { StorageError } from "./errors.ts";

/** What a cache needs: JSON in and out. */
export interface CacheKV {
  get(key: string, type: "json"): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

/**
 * What is stored under a key, for a value whose absence means something: no installation, no limit on a
 * connection, a revoked token. A failed read is an error, never "nothing stored".
 */
export async function readStored(kv: CacheKV, key: string): Promise<unknown> {
  try {
    return await kv.get(key, "json");
  } catch (error) {
    throw new StorageError(`Could not read ${key.split(":")[0]} from KV`, { cause: error });
  }
}

/** Keeps a value the owner counts on. A failed write (KV's daily writes used up) is an error with words of its own. */
export async function writeStored(kv: CacheKV, key: string, value: unknown, options?: { expirationTtl?: number }): Promise<void> {
  try {
    await kv.put(key, JSON.stringify(value), options);
  } catch (error) {
    throw new StorageError(`Could not write ${key.split(":")[0]} to KV`, { cause: error });
  }
}

/** What the installation, the connections and the settings need. */
export interface AppKV extends CacheKV {
  delete(key: string): Promise<void>;
}

export async function deleteStored(kv: AppKV, key: string): Promise<void> {
  try {
    await kv.delete(key);
  } catch (error) {
    throw new StorageError(`Could not delete ${key.split(":")[0]} from KV`, { cause: error });
  }
}

/** Deletes what nothing reads any more, which only takes space: a failure is logged, and stops nothing. */
export const forgetStored = (kv: AppKV, key: string): Promise<void> => deleteStored(kv, key).catch((error) => console.warn(error));

/** The whole of it, with the bytes the search index is kept in. */
export interface MemoryKV extends AppKV {
  get(key: string, type: "json"): Promise<unknown>;
  get(key: string, type: "arrayBuffer"): Promise<ArrayBuffer | null>;
  put(key: string, value: string | ArrayBuffer, options?: { expirationTtl?: number }): Promise<void>;
}
