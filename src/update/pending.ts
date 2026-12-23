/** An update on its way: pushed to the owner's copy, while Workers Builds deploys it. */

import type { AppKV } from "../kv.ts";
import { compareVersions, isVersion } from "../release-format.ts";
import { VERSION } from "../version.ts";

/** An update was pushed to the owner's copy: Workers Builds is deploying it. */
export interface PendingUpdate {
  target: string;
  commit: string;
  since: string;
}

const PENDING_KEY = "update-pending:v1";
const PENDING_TTL = 24 * 3600;
const OWN_WRITE_MS = 60_000;

/** The last pending update this isolate wrote: KV may not return it yet on the very next request. */
let ownPending: { value: PendingUpdate; at: number } | undefined;

/** Forgets this isolate's own write (tests). */
export function forgetPending(): void {
  ownPending = undefined;
}

export async function writePending(kv: AppKV, value: PendingUpdate): Promise<void> {
  ownPending = { value, at: Date.now() };
  await kv.put(PENDING_KEY, JSON.stringify(value), { expirationTtl: PENDING_TTL });
}

/** The update on its way, while this Worker still runs an older version; forgotten once it runs `target` or newer. */
export async function readPending(kv: AppKV, current = VERSION, now = Date.now()): Promise<PendingUpdate | null> {
  let value: PendingUpdate | null = null;
  try {
    const raw = (await kv.get(PENDING_KEY, "json")) as PendingUpdate | null;
    if (raw && isVersion(raw.target) && typeof raw.commit === "string" && typeof raw.since === "string") value = raw;
  } catch {
    value = null;
  }
  if (!value && ownPending && now - ownPending.at < OWN_WRITE_MS) value = ownPending.value;
  if (!value) return null;
  if (compareVersions(current, value.target) >= 0) {
    ownPending = undefined;
    try {
      await kv.delete(PENDING_KEY);
    } catch (error) {
      console.warn("Could not forget the finished update", error);
    }
    return null;
  }
  return { target: value.target, commit: value.commit, since: value.since };
}
