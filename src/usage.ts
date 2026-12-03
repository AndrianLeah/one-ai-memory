/**
 * When each connection was last used, for the web interface. Counted in
 * 10-minute periods instead of single requests, so an assistant that calls
 * many tools in a row costs at most one KV write per period.
 */

import type { AppKV, CacheKV } from "./store.ts";

export interface Usage {
  /** ISO time of the last recorded period. */
  last: string;
  /** Active periods per day (YYYY-MM-DD, UTC), last 30 days. */
  days: Record<string, number>;
}

const PERIOD_MS = 10 * 60_000;
const KEEP_DAYS = 30;
const TTL_SECONDS = 180 * 24 * 3600;

const key = (connectionId: string) => `usage:v1:${connectionId}`;

export async function recordUse(kv: CacheKV, connectionId: string, now = Date.now()): Promise<void> {
  try {
    const current = (await kv.get(key(connectionId), "json")) as Usage | null;
    if (current && now - Date.parse(current.last) < PERIOD_MS) return;
    const today = new Date(now).toISOString().slice(0, 10);
    const oldest = new Date(now - KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
    const days: Record<string, number> = {};
    for (const [day, count] of Object.entries(current?.days ?? {})) if (day >= oldest) days[day] = count;
    days[today] = (days[today] ?? 0) + 1;
    await kv.put(key(connectionId), JSON.stringify({ last: new Date(now).toISOString(), days } satisfies Usage), {
      expirationTtl: TTL_SECONDS,
    });
  } catch (error) {
    console.warn("Could not record connection usage", error);
  }
}

export async function readUsage(kv: CacheKV, connectionId: string): Promise<Usage | null> {
  try {
    return (await kv.get(key(connectionId), "json")) as Usage | null;
  } catch {
    return null;
  }
}

export async function forgetUsage(kv: AppKV, connectionId: string): Promise<void> {
  await kv.delete(key(connectionId));
}
