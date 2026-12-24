/**
 * When each connection was last used, and how its chats go, for the web interface.
 * Counted in 10-minute periods instead of single requests, so an assistant that
 * calls many tools in a row costs at most one KV write per period.
 *
 * The server is stateless and never sees a conversation: a chat here is a run of
 * tool calls from one connection with no gap over half an hour (two chats at once
 * count as one). A long conversation loads the memory once and comes back to it hours
 * later, to save: after a pause, calls that don't load it go on with the chat for 12
 * hours from the last loading, instead of counting as a chat that skipped the rules.
 * So a chat that really skips them in those hours can't be told apart.
 *
 * For each chat it notes whether the assistant loaded the memory (memory_context),
 * whether that was its first call, and whether it saved anything: at most two more
 * writes per chat, and one per period in which it loads the memory again.
 */

import { type AppKV, type CacheKV, forgetStored, readStored, writeStored } from "./kv.ts";

/** Chats that started on one day. */
export interface ChatCounts {
  chats: number;
  /** Chats that called memory_context. */
  loaded: number;
  /** Chats whose first tool call was memory_context. */
  first: number;
  /** Chats that changed the memory. */
  saved: number;
}

export interface Usage {
  /** ISO time of the last recorded period. */
  last: string;
  /** Active periods per day (YYYY-MM-DD, UTC), last 30 days. */
  days: Record<string, number>;
  /** The chat in progress: its start, its last recorded tool call, and what it did so far. */
  chat?: { start: string; last: string; loaded: boolean; saved: boolean };
  /** Chats per day they started (YYYY-MM-DD, UTC), last 30 days. */
  chats?: Record<string, ChatCounts>;
  /** ISO time of the last recorded loading of the memory. */
  lastLoaded?: string;
  /** How `chat` and `chats` were counted: see COUNTING. */
  counting?: number;
}

/** What one request did: the tools it called, in order, and whether it changed the memory. */
export interface Seen {
  tools?: readonly string[];
  saved?: boolean;
}

const PERIOD_MS = 10 * 60_000;
const CHAT_GAP_MS = 30 * 60_000;
/** How long after a loading of the memory a pause doesn't end the chat. */
const LOADED_MS = 12 * 60 * 60_000;
const DAY_MS = 86_400_000;
const KEEP_DAYS = 30;
const TTL_SECONDS = 180 * 24 * 3600;
const LOAD_TOOL = "memory_context";
/** The current way of counting chats. A record counted in another way starts its chats again, and keeps the rest. */
export const COUNTING = 2;

const key = (connectionId: string) => `usage:v1:${connectionId}`;
const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);
const iso = (time: number) => new Date(time).toISOString();

async function storedUsage(kv: CacheKV, connectionId: string): Promise<Usage | null> {
  const usage = (await readStored(kv, key(connectionId))) as Usage | null;
  if (usage && usage.counting !== COUNTING) {
    delete usage.chat;
    delete usage.chats;
  }
  return usage;
}

export async function recordUse(kv: CacheKV, connectionId: string, seen: Seen = {}, now = Date.now()): Promise<void> {
  try {
    const next = nextUsage(await storedUsage(kv, connectionId), seen, now);
    if (next) await writeStored(kv, key(connectionId), { ...next, counting: COUNTING }, { expirationTtl: TTL_SECONDS });
  } catch (error) {
    console.warn("Could not record connection usage", error);
  }
}

/** The record after one request, or null when nothing changed that is worth a write. */
export function nextUsage(current: Usage | null, seen: Seen, now: number): Usage | null {
  const next: Usage = current ? structuredClone(current) : { last: iso(now), days: {} };
  let changed = false;
  if (!current || now - Date.parse(current.last) >= PERIOD_MS) {
    next.last = iso(now);
    next.days[dayOf(now)] = (next.days[dayOf(now)] ?? 0) + 1;
    changed = true;
  }

  const tools = seen.tools ?? [];
  if (tools.length > 0 || seen.saved) {
    const chats = (next.chats ??= {});
    const countsOn = (day: string) => (chats[day] ??= { chats: 0, loaded: 0, first: 0, saved: 0 });
    const loads = tools.includes(LOAD_TOOL);
    const sinceLoaded = next.lastLoaded ? now - Date.parse(next.lastLoaded) : Infinity;
    const goesOn = !loads && sinceLoaded <= LOADED_MS;
    let chat = next.chat;
    if (!chat || (now - Date.parse(chat.last) > CHAT_GAP_MS && !goesOn)) {
      chat = next.chat = { start: iso(now), last: iso(now), loaded: false, saved: false };
      const counts = countsOn(dayOf(now));
      counts.chats += 1;
      if (tools[0] === LOAD_TOOL) counts.first += 1;
      changed = true;
    } else if (now - Date.parse(chat.last) >= PERIOD_MS) {
      chat.last = iso(now);
      changed = true;
    }
    // Counted on the day the chat started, like its start.
    const counts = countsOn(dayOf(Date.parse(chat.start)));
    // `goesOn` here: a chat that loaded the memory before its counts started again.
    if ((loads || goesOn) && !chat.loaded) {
      chat.loaded = true;
      counts.loaded += 1;
      changed = true;
    }
    if (loads && (changed || sinceLoaded >= PERIOD_MS)) {
      next.lastLoaded = iso(now);
      changed = true;
    }
    if (seen.saved && !chat.saved) {
      chat.saved = true;
      counts.saved += 1;
      changed = true;
    }
  }
  if (!changed) return null;

  const oldest = dayOf(now - KEEP_DAYS * DAY_MS);
  for (const day of Object.keys(next.days)) if (day < oldest) delete next.days[day];
  for (const day of Object.keys(next.chats ?? {})) if (day < oldest) delete next.chats![day];
  return next;
}

/** The chats of the last `days` days (today included), added up. */
export function chatsOver(chats: Usage["chats"], days: number, now = Date.now()): ChatCounts {
  const total: ChatCounts = { chats: 0, loaded: 0, first: 0, saved: 0 };
  const oldest = dayOf(now - (days - 1) * DAY_MS);
  for (const [day, counts] of Object.entries(chats ?? {})) {
    if (day < oldest) continue;
    total.chats += counts.chats;
    total.loaded += counts.loaded;
    total.first += counts.first;
    total.saved += counts.saved;
  }
  return total;
}

/** Active periods on each of the last `days` days, oldest first, today last. */
export const activityOver = (periods: Usage["days"] | undefined, days: number, now = Date.now()): number[] =>
  Array.from({ length: days }, (_, i) => periods?.[dayOf(now - (days - 1 - i) * DAY_MS)] ?? 0);

export async function readUsage(kv: CacheKV, connectionId: string): Promise<Usage | null> {
  try {
    return await storedUsage(kv, connectionId);
  } catch {
    return null;
  }
}

export async function forgetUsage(kv: AppKV, connectionId: string): Promise<void> {
  await forgetStored(kv, key(connectionId));
}
