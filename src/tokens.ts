/**
 * Tokens for cloud agents (Codex cloud, Antigravity remote agents…), which can't
 * open a browser to connect with OAuth. The owner creates one in the web app and
 * sees it once; only its SHA-256 is kept, with a connection id, so the token's
 * name, access and usage live under the same keys as any connection's
 * (names.ts, access.ts, usage.ts). Like an OAuth connection it lasts while it is
 * used at least once every 90 days: KV forgets the record otherwise.
 */

import type { AppKV, CacheKV } from "./store.ts";

export const TOKEN_PREFIX = "oam_";
export const MAX_TOKENS = 20;
export const TOKEN_TTL_SECONDS = 90 * 24 * 3600;
/** A used token's record is written again (its 90 days start over) at most once a day. */
const RENEW_AFTER_MS = 86_400_000;
/** `oam_` and 32 random bytes in base64url. */
const TOKEN_PATTERN = /^oam_[A-Za-z0-9_-]{43}$/;
const LIST_KEY = "tokens:v1";
const recordKey = (hash: string) => `token:v1:${hash}`;

export interface TokenRecord {
  connectionId: string;
  label: string;
  /** The owner who created it: a token made under another owner stops working. */
  githubId: string;
  login: string;
  createdAt: string;
  renewedAt: string;
}

/** The list Connections reads (the record holds the rest). */
interface TokenEntry {
  connectionId: string;
  hash: string;
  createdAt: string;
}

export function isToken(value: string): boolean {
  return TOKEN_PATTERN.test(value);
}

export async function hashToken(token: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** null when the owner already has MAX_TOKENS tokens (a previous owner's don't count). */
export async function createToken(
  kv: AppKV,
  owner: { githubId: string; login: string },
  label: string,
  now = Date.now(),
): Promise<{ token: string; connectionId: string } | null> {
  const live = await liveTokens(kv);
  if (live.filter(({ record }) => record.githubId === owner.githubId).length >= MAX_TOKENS) return null;
  const token = newToken();
  const hash = await hashToken(token);
  const at = new Date(now).toISOString();
  const record: TokenRecord = { connectionId: crypto.randomUUID(), label, githubId: owner.githubId, login: owner.login, createdAt: at, renewedAt: at };
  await kv.put(recordKey(hash), JSON.stringify(record), { expirationTtl: TOKEN_TTL_SECONDS });
  await writeList(kv, [...live.map(({ entry }) => entry), { connectionId: record.connectionId, hash, createdAt: at }]);
  return { token, connectionId: record.connectionId };
}

/** The token's record, or null for a malformed, unknown, revoked or expired token. Never writes. */
export async function findToken(kv: CacheKV, token: string): Promise<TokenRecord | null> {
  if (!isToken(token)) return null;
  const hash = await hashToken(token);
  const [value, list] = await Promise.all([kv.get(recordKey(hash), "json"), kv.get(LIST_KEY, "json")]);
  const record = recordOf(value);
  // The list is what Connections shows and what Revoke rewrites: a record it doesn't hold
  // (one a location still caches after a revoke, or one lost when two writes raced) never
  // works, so no token works unseen, and a renewal never brings a revoked one back.
  const listed = Array.isArray(list) && list.some((entry) => (entry as Partial<TokenEntry> | null)?.hash === hash);
  if (!record || !listed) return null;
  return record;
}

/**
 * Starts a used token's 90 days over, at most once a day: called after a call the owner
 * check let through, so a token refused for another owner runs out. Best-effort, like the
 * usage record: a failed write (KV's daily writes used up) leaves it for a later call.
 */
export async function renewToken(kv: CacheKV, token: string, record: TokenRecord, now = Date.now()): Promise<void> {
  if (now - Date.parse(record.renewedAt) < RENEW_AFTER_MS) return;
  try {
    await kv.put(recordKey(await hashToken(token)), JSON.stringify({ ...record, renewedAt: new Date(now).toISOString() }), {
      expirationTtl: TOKEN_TTL_SECONDS,
    });
  } catch (error) {
    console.warn("Could not renew a token's 90 days", error);
  }
}

/** The tokens that still work, oldest first. Never writes: expired entries leave the list on the next create or revoke. */
export async function listTokens(kv: CacheKV): Promise<TokenRecord[]> {
  return (await liveTokens(kv)).map(({ record }) => record);
}

/**
 * A new token for the same connection, for an agent that lost its own: the old one stops
 * working, the name, access and history stay (they are kept by the connection id). null
 * when no working token has this connection id.
 */
export async function regenerateToken(kv: AppKV, connectionId: string, now = Date.now()): Promise<string | null> {
  const live = await liveTokens(kv);
  const target = live.find(({ entry }) => entry.connectionId === connectionId);
  if (!target) return null;
  const token = newToken();
  const hash = await hashToken(token);
  const record: TokenRecord = { ...target.record, renewedAt: new Date(now).toISOString() };
  await kv.put(recordKey(hash), JSON.stringify(record), { expirationTtl: TOKEN_TTL_SECONDS });
  await kv.delete(recordKey(target.entry.hash));
  await writeList(kv, live.map(({ entry }) => (entry === target.entry ? { ...entry, hash } : entry)));
  return token;
}

/** false when no working token has this connection id. */
export async function revokeToken(kv: AppKV, connectionId: string): Promise<boolean> {
  const live = await liveTokens(kv);
  const target = live.find(({ entry }) => entry.connectionId === connectionId);
  if (!target) return false;
  await kv.delete(recordKey(target.entry.hash));
  await writeList(kv, live.filter((item) => item !== target).map(({ entry }) => entry));
  return true;
}

async function liveTokens(kv: CacheKV): Promise<Array<{ entry: TokenEntry; record: TokenRecord }>> {
  const value = await kv.get(LIST_KEY, "json");
  const entries = (Array.isArray(value) ? value : []).filter(
    (entry): entry is TokenEntry => typeof entry?.connectionId === "string" && typeof entry?.hash === "string" && typeof entry?.createdAt === "string",
  );
  const records = await Promise.all(entries.map(async (entry) => recordOf(await kv.get(recordKey(entry.hash), "json"))));
  return entries.flatMap((entry, i) => (records[i] ? [{ entry, record: records[i] }] : []));
}

async function writeList(kv: CacheKV, entries: TokenEntry[]): Promise<void> {
  await kv.put(LIST_KEY, JSON.stringify(entries));
}

function recordOf(value: unknown): TokenRecord | null {
  const record = value as Partial<TokenRecord> | null;
  const fields = ["connectionId", "label", "githubId", "login", "createdAt", "renewedAt"] as const;
  return record && fields.every((field) => typeof record[field] === "string") ? (record as TokenRecord) : null;
}

function newToken(): string {
  return TOKEN_PREFIX + base64url(crypto.getRandomValues(new Uint8Array(32)));
}

function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
