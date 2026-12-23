/** The index as KV keeps it: one binary value with every vector, and a small one that says which commit it follows. */

import { deleteStored, type MemoryKV } from "../kv.ts";
import { PASSAGES_VERSION } from "./passages.ts";
import { DIMS, MODEL, WORDS } from "./vectors.ts";

const KEY = "semantic-index:v1";

/** Small: which commit the index follows and whether it is complete, read without the vectors. */
const STATE_KEY = "semantic-index:v1:state";

/** Set for an hour after Workers AI failed, so every request doesn't try again. */
const FAILED_KEY = "semantic-index:v1:failed";
const FAILED_TTL = 3600;

export const FORMAT = 1;

interface IndexHeader {
  format: number;
  /** How the notes were cut into passages (PASSAGES_VERSION). */
  passagesVersion: number;
  model: string;
  dims: number;
  /** The memory's commit when the index was last brought up to date. */
  commit: string;
  /** Every passage of the memory has its vector. */
  complete: boolean;
  /** Files whose passages are all in, with the blob sha they were cut from. */
  files: Record<string, string>;
  /** path, line, heading, hash of the passage's text. */
  passages: Array<[string, number, string, string]>;
}

export interface SemanticIndex {
  header: IndexHeader;
  scales: Float32Array;
  bits: Uint32Array;
  vectors: Int8Array;
}

export interface IndexState {
  commit: string;
  complete: boolean;
  passages: number;
  passagesVersion: number;
}

export function encodeIndex(index: SemanticIndex): ArrayBuffer {
  const json = new TextEncoder().encode(JSON.stringify(index.header));
  const n = index.header.passages.length;
  const headerEnd = (12 + json.length + 3) & ~3;
  const buffer = new ArrayBuffer(headerEnd + n * 4 + n * WORDS * 4 + n * DIMS);
  const view = new DataView(buffer);
  view.setUint32(0, 0x534d414f, true); // "OAMS"
  view.setUint32(4, FORMAT, true);
  view.setUint32(8, json.length, true);
  new Uint8Array(buffer, 12, json.length).set(json);
  new Float32Array(buffer, headerEnd, n).set(index.scales.subarray(0, n));
  new Uint32Array(buffer, headerEnd + n * 4, n * WORDS).set(index.bits.subarray(0, n * WORDS));
  new Int8Array(buffer, headerEnd + n * 4 + n * WORDS * 4, n * DIMS).set(index.vectors.subarray(0, n * DIMS));
  return buffer;
}

export function decodeIndex(buffer: ArrayBuffer): SemanticIndex | null {
  try {
    const view = new DataView(buffer);
    if (view.getUint32(0, true) !== 0x534d414f || view.getUint32(4, true) !== FORMAT) return null;
    const length = view.getUint32(8, true);
    const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 12, length))) as IndexHeader;
    if (header.model !== MODEL || header.dims !== DIMS || header.passagesVersion !== PASSAGES_VERSION || !Array.isArray(header.passages)) return null;
    const n = header.passages.length;
    const headerEnd = (12 + length + 3) & ~3;
    if (buffer.byteLength !== headerEnd + n * 4 + n * WORDS * 4 + n * DIMS) return null;
    return {
      header,
      scales: new Float32Array(buffer, headerEnd, n),
      bits: new Uint32Array(buffer, headerEnd + n * 4, n * WORDS),
      vectors: new Int8Array(buffer, headerEnd + n * 4 + n * WORDS * 4, n * DIMS),
    };
  } catch {
    return null;
  }
}

export async function loadIndex(kv: MemoryKV): Promise<SemanticIndex | null> {
  try {
    const buffer = await kv.get(KEY, "arrayBuffer");
    return buffer ? decodeIndex(buffer) : null;
  } catch {
    return null;
  }
}

export async function loadState(kv: MemoryKV): Promise<IndexState | null> {
  try {
    const state = (await kv.get(STATE_KEY, "json")) as IndexState | null;
    // An index cut another way is behind, whatever its commit.
    return state && typeof state.commit === "string" && state.passagesVersion === PASSAGES_VERSION ? state : null;
  } catch {
    return null;
  }
}

/** Since when Workers AI is left alone after failing (null: it may be asked). */
export async function failedSince(kv: MemoryKV): Promise<string | null> {
  try {
    const failed = (await kv.get(FAILED_KEY, "json")) as { at?: string } | null;
    return typeof failed?.at === "string" ? failed.at : null;
  } catch {
    return null;
  }
}

/** The vectors first, then the state that says they are there. */
export async function saveIndex(kv: MemoryKV, index: SemanticIndex): Promise<IndexState> {
  await kv.put(KEY, encodeIndex(index));
  return saveState(kv, index);
}

export async function saveState(kv: MemoryKV, { header }: SemanticIndex): Promise<IndexState> {
  const state: IndexState = { commit: header.commit, complete: header.complete, passages: header.passages.length, passagesVersion: header.passagesVersion };
  await kv.put(STATE_KEY, JSON.stringify(state));
  return state;
}

/** Workers AI failed: it is left alone for an hour. */
export async function markFailed(kv: MemoryKV, error: unknown): Promise<void> {
  await kv.put(FAILED_KEY, JSON.stringify({ at: new Date().toISOString(), error: String(error).slice(0, 300) }), { expirationTtl: FAILED_TTL });
}

/** Search by meaning turned off: the vectors go. */
export async function deleteIndex(kv: MemoryKV): Promise<void> {
  await Promise.all([KEY, STATE_KEY, FAILED_KEY].map((key) => deleteStored(kv, key)));
}
