/**
 * Search by meaning, next to the keyword search of search.ts.
 *
 * Each note is cut into passages (its sections; lessons and journal entries one
 * by one). Workers AI turns each passage into a vector (bge-m3, 1,024 numbers, good
 * in English and Italian alike), and the vectors live in the KV namespace the
 * Worker already has, as one binary value: a JSON header (which passages, from
 * which file version) and three arrays: one scale per passage, the passages' sign
 * bits, and their int8 vectors. Nothing new to create in Cloudflare: Workers AI
 * needs only the `ai` binding.
 *
 * A search embeds the query, compares its sign bits with every passage's (Hamming
 * distance, in the WebAssembly module of scripts/search-wasm.mjs), then scores the
 * nearest few exactly with int8 dot products. Plain JavaScript loops would be too
 * slow in a fresh isolate for the free plan's 10 ms of CPU.
 *
 * The index follows the memory a little behind: once the memory has been unchanged
 * for two minutes, the next request that reads it runs a step after the response,
 * which embeds at most a few dozen passages. Saves come in bursts and each step is a
 * KV write, so a burst costs one step. Passages are keyed by a hash of their text, so
 * an edit embeds only what it changed. When anything fails (no binding, the daily
 * free quota used up), search by keyword answers alone.
 */

import { stripMarkup } from "./search.ts";
import type { SearchHit } from "./search.ts";
import type { Snapshot } from "./store.ts";

export const MODEL = "@cf/baai/bge-m3";
export const DIMS = 1024;
const WORDS = DIMS / 32;
const KEY = "semantic-index:v1";
/** Small: which commit the index follows and whether it is complete, read without the vectors. */
const STATE_KEY = "semantic-index:v1:state";
/** Set for an hour after Workers AI failed, so every request doesn't try again. */
const FAILED_KEY = "semantic-index:v1:failed";
const FAILED_TTL = 3600;
const FORMAT = 1;
/** Raise it whenever passagesOf cuts notes differently: every index built before is then rebuilt. */
const PASSAGES_VERSION = 2;
/** Texts per Workers AI call. */
const AI_BATCH = 32;
/** Passages embedded per step after a request, and per step while the index fills from Settings. */
export const STEP_BACKGROUND = 32;
export const STEP_FILL = 64;
/**
 * How long the memory stays unchanged before the index follows it. An assistant saves
 * a few notes seconds apart when it wraps up, and a step after every save would cost
 * two KV writes each time, on a free plan that allows 1,000 a day.
 */
export const QUIET_MS = 2 * 60_000;
/** How many nearest passages (by sign bits) get an exact score. */
const RERANK = 30;
/**
 * Passages group paragraphs and list items up to this size: one rule among five in a
 * section was lost in a single passage, while a lesson's few bullets still fit together.
 */
const MAX_CHARS = 800;
const MIN_CHARS = 12;
/** Ranking: similarity plus this much of the keyword score (normalised to the best hit). */
const KEYWORD_BOOST = 0.05;
/** Below this similarity a note found only by meaning is left out. */
const FLOOR = 0.45;
/**
 * Notes scoring more than this below the best one are left out: with bge-m3 on a real
 * memory the right note led and long unrelated notes trailed it by 0.1 or more, while
 * still scoring 0.4 to 0.5 (a long note has many passages to match by chance).
 */
const WINDOW = 0.1;

// ---- dependencies ------------------------------------------------------------------------------

/** The exports of src/search.wasm. */
export interface SearchEngine {
  memory: WebAssembly.Memory;
  hamming(n: number, words: number, q: number, bits: number, out: number): void;
  dots(count: number, dims: number, q: number, idx: number, vectors: number, out: number): void;
}

export function engineOf(module: WebAssembly.Module): SearchEngine {
  return new WebAssembly.Instance(module, {}).exports as unknown as SearchEngine;
}

/** Turns texts into vectors (one per text, in order). */
export type Embed = (texts: string[]) => Promise<number[][]>;

/** The part of KVNamespace the index uses. */
export interface SemanticKV {
  get(key: string, type: "arrayBuffer"): Promise<ArrayBuffer | null>;
  get(key: string, type: "json"): Promise<unknown>;
  put(key: string, value: string | ArrayBuffer, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

/** What the Worker's entry provides: the compiled module and Workers AI. */
export interface SemanticDeps {
  engine: SearchEngine;
  embed: Embed;
}

export interface Semantic extends SemanticDeps {
  kv: SemanticKV;
}

/** Workers AI's bge-m3, through the Worker's `ai` binding. */
export function workersAiEmbed(ai: Ai): Embed {
  return async (texts) => {
    const out: number[][] = [];
    for (let i = 0; i < texts.length; i += AI_BATCH) {
      const batch = texts.slice(i, i + AI_BATCH);
      const result = (await ai.run(MODEL, { text: batch } as never)) as { data?: unknown };
      const data = result?.data;
      if (!Array.isArray(data) || data.length !== batch.length || !data.every((v) => Array.isArray(v) && v.length === DIMS)) {
        throw new Error("Workers AI answered without the expected embeddings.");
      }
      out.push(...(data as number[][]));
    }
    return out;
  };
}

// ---- passages ------------------------------------------------------------------------------------

export interface PassageText {
  path: string;
  /** 0-based line where the passage starts (its heading, or its first paragraph). */
  line: number;
  heading: string;
  /** What gets embedded: the note's title and the heading, then the passage. */
  text: string;
}

/** A note cut into passages: its introduction, then each ## and ### section, long ones in paragraphs. */
export function passagesOf(path: string, content: string): PassageText[] {
  const lines = content.split("\n");
  let title = path.replace(/\.md$/, "").split("/").pop() ?? path;
  const sections: Array<{ line: number; heading: string; body: Array<{ line: number; text: string }> }> = [];
  let current: (typeof sections)[number] = { line: 0, heading: "", body: [] };
  sections.push(current);
  let fence = false;
  lines.forEach((raw, i) => {
    if (/^\s*(?:```|~~~)/.test(raw)) fence = !fence;
    const h1 = fence ? null : /^#\s+(.+)$/.exec(raw);
    const h = fence ? null : /^#{2,3}\s+(.+)$/.exec(raw);
    if (h1 && sections.length === 1 && !current.body.some((b) => b.text.trim())) {
      title = stripMarkup(h1[1]!).trim() || title;
      return;
    }
    if (h) {
      current = { line: i, heading: stripMarkup(h[1]!).trim(), body: [] };
      sections.push(current);
      return;
    }
    current.body.push({ line: i, text: raw });
  });

  const out: PassageText[] = [];
  for (const section of sections) {
    // Paragraphs and top-level list items (a rule, a step), with the line each starts on.
    const paragraphs: Array<{ line: number; text: string }> = [];
    let para: { line: number; parts: string[] } | null = null;
    for (const { line, text } of section.body) {
      const item = /^(?:[-*+]|\d+\.)\s/.test(text);
      if (!text.trim() || (item && para)) {
        if (para) paragraphs.push({ line: para.line, text: para.parts.join(" ") });
        para = null;
        if (!text.trim()) continue;
      }
      if (!para) para = { line, parts: [] };
      para.parts.push(text.trim());
    }
    if (para) paragraphs.push({ line: para.line, text: para.parts.join(" ") });

    // Paragraphs grouped up to MAX_CHARS; a section's first group starts at its heading.
    const chunks: Array<{ line: number; parts: string[] }> = [];
    let size = 0;
    for (const p of paragraphs) {
      const last = chunks[chunks.length - 1];
      if (last && size + p.text.length <= MAX_CHARS) {
        last.parts.push(p.text);
        size += p.text.length + 1;
      } else {
        chunks.push({ line: chunks.length === 0 && section.heading ? section.line : p.line, parts: [p.text] });
        size = p.text.length + 1;
      }
    }
    const prefix = section.heading ? `${title} › ${section.heading}` : title;
    for (const chunk of chunks) {
      const body = chunk.parts.join("\n").replace(/[ \t]+/g, " ").trim().slice(0, MAX_CHARS);
      if (body.length >= MIN_CHARS) out.push({ path, line: chunk.line, heading: section.heading, text: `${prefix}\n${body}` });
    }
  }
  return out;
}

async function hashOf(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...digest.subarray(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---- vectors -------------------------------------------------------------------------------------

export interface Quantized {
  /** Multiply an int8 dot product by both scales to get the cosine similarity. */
  scale: number;
  q: Int8Array;
  bits: Uint32Array;
}

/** A vector normalised, then as int8 with one scale, and as sign bits. */
export function quantize(vector: ArrayLike<number>): Quantized {
  let norm = 0;
  for (let k = 0; k < DIMS; k++) norm += vector[k]! * vector[k]!;
  norm = Math.sqrt(norm) || 1;
  let max = 0;
  for (let k = 0; k < DIMS; k++) max = Math.max(max, Math.abs(vector[k]! / norm));
  const scale = max / 127 || 1;
  const q = new Int8Array(DIMS);
  const bits = new Uint32Array(WORDS);
  for (let k = 0; k < DIMS; k++) {
    const u = vector[k]! / norm;
    q[k] = Math.max(-127, Math.min(127, Math.round(u / scale)));
    if (u > 0) bits[k >>> 5]! |= 1 << (k & 31);
  }
  return { scale, q, bits };
}

// ---- the index -----------------------------------------------------------------------------------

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

export async function loadIndex(kv: SemanticKV): Promise<SemanticIndex | null> {
  try {
    const buffer = await kv.get(KEY, "arrayBuffer");
    return buffer ? decodeIndex(buffer) : null;
  } catch {
    return null;
  }
}

export async function loadState(kv: SemanticKV): Promise<IndexState | null> {
  try {
    const state = (await kv.get(STATE_KEY, "json")) as IndexState | null;
    // An index cut another way is behind, whatever its commit.
    return state && typeof state.commit === "string" && state.passagesVersion === PASSAGES_VERSION ? state : null;
  } catch {
    return null;
  }
}

/** Since when Workers AI is left alone after failing (null: it may be asked). */
export async function failedSince(kv: SemanticKV): Promise<string | null> {
  try {
    const failed = (await kv.get(FAILED_KEY, "json")) as { at?: string } | null;
    return typeof failed?.at === "string" ? failed.at : null;
  } catch {
    return null;
  }
}

/** Search by meaning turned off: the vectors go. */
export async function deleteIndex(kv: SemanticKV): Promise<void> {
  await Promise.all([kv.delete(KEY), kv.delete(STATE_KEY), kv.delete(FAILED_KEY)]);
}

const isNote = (path: string) => path.endsWith(".md");

/**
 * One step towards an index of this snapshot: reuses every vector it can (same
 * file version, or the same passage text elsewhere), embeds at most `step` new
 * passages, and stores the result. Returns the index's state after the step.
 */
export async function refreshIndex(semantic: Semantic, snapshot: Snapshot, step: number): Promise<IndexState> {
  const { kv, embed } = semantic;
  const old = await loadIndex(kv);
  if (old && old.header.commit === snapshot.commit && old.header.complete) {
    return { commit: snapshot.commit, complete: true, passages: old.header.passages.length, passagesVersion: PASSAGES_VERSION };
  }
  if (await failedSince(kv)) throw new Error("Workers AI failed less than an hour ago.");

  const byHash = new Map<string, number>();
  old?.header.passages.forEach((p, i) => byHash.set(p[3], i));
  const oldByFile = new Map<string, number[]>();
  old?.header.passages.forEach((p, i) => {
    const list = oldByFile.get(p[0]);
    if (list) list.push(i);
    else oldByFile.set(p[0], [i]);
  });

  type Entry = { path: string; line: number; heading: string; hash: string; from: number | null; text: string | null };
  const entries: Entry[] = [];
  const files: Record<string, string> = {};
  const waiting = new Map<string, number>(); // path → passages still without a vector
  for (const path of Object.keys(snapshot.files).filter(isNote).sort()) {
    const file = snapshot.files[path]!;
    if (old && old.header.files[path] === file.version) {
      for (const i of oldByFile.get(path) ?? []) {
        const [, line, heading, hash] = old.header.passages[i]!;
        entries.push({ path, line, heading, hash, from: i, text: null });
      }
      files[path] = file.version;
      continue;
    }
    for (const passage of passagesOf(path, file.content)) {
      const hash = await hashOf(passage.text);
      const from = byHash.get(hash) ?? null;
      entries.push({ path, line: passage.line, heading: passage.heading, hash, from, text: from === null ? passage.text : null });
      if (from === null) waiting.set(path, (waiting.get(path) ?? 0) + 1);
    }
  }

  // Embed the first `step` passages that need it; the rest wait for the next step.
  const todo = entries.filter((e) => e.from === null);
  const now = todo.slice(0, step);
  let vectors: number[][] = [];
  if (now.length) {
    try {
      vectors = await embed(now.map((e) => e.text!));
    } catch (error) {
      await kv.put(FAILED_KEY, JSON.stringify({ at: new Date().toISOString(), error: String(error).slice(0, 300) }), { expirationTtl: FAILED_TTL });
      throw error;
    }
  }
  const fresh = new Map<Entry, Quantized>();
  now.forEach((e, i) => fresh.set(e, quantize(vectors[i]!)));
  for (const e of now) waiting.set(e.path, (waiting.get(e.path) ?? 1) - 1);
  for (const path of Object.keys(snapshot.files).filter(isNote)) {
    if (!(path in files) && !(waiting.get(path) ?? 0)) files[path] = snapshot.files[path]!.version;
  }

  const kept = entries.filter((e) => e.from !== null || fresh.has(e));
  const n = kept.length;
  const index: SemanticIndex = {
    header: {
      format: FORMAT,
      passagesVersion: PASSAGES_VERSION,
      model: MODEL,
      dims: DIMS,
      commit: snapshot.commit,
      complete: todo.length <= now.length,
      files,
      passages: kept.map((e) => [e.path, e.line, e.heading, e.hash]),
    },
    scales: new Float32Array(n),
    bits: new Uint32Array(n * WORDS),
    vectors: new Int8Array(n * DIMS),
  };
  kept.forEach((e, i) => {
    const q = fresh.get(e);
    if (q) {
      index.scales[i] = q.scale;
      index.bits.set(q.bits, i * WORDS);
      index.vectors.set(q.q, i * DIMS);
    } else {
      const j = e.from!;
      index.scales[i] = old!.scales[j]!;
      index.bits.set(old!.bits.subarray(j * WORDS, (j + 1) * WORDS), i * WORDS);
      index.vectors.set(old!.vectors.subarray(j * DIMS, (j + 1) * DIMS), i * DIMS);
    }
  });
  await kv.put(KEY, encodeIndex(index));
  const state: IndexState = { commit: snapshot.commit, complete: index.header.complete, passages: n, passagesVersion: PASSAGES_VERSION };
  await kv.put(STATE_KEY, JSON.stringify(state));
  return state;
}

/** Whether the index is behind this snapshot. */
export async function isBehind(kv: SemanticKV, snapshot: Snapshot): Promise<boolean> {
  const state = await loadState(kv);
  return !state || state.commit !== snapshot.commit || !state.complete;
}

/** Whether the memory has stayed unchanged for QUIET_MS; a snapshot without a date counts as quiet. */
function isQuiet(snapshot: Snapshot, now: number): boolean {
  const changed = Date.parse(snapshot.at ?? "");
  return Number.isNaN(changed) || now - changed >= QUIET_MS;
}

/** How many passages the memory has, for the progress shown while the index fills. */
export function passageCount(snapshot: Snapshot): number {
  return Object.entries(snapshot.files)
    .filter(([path]) => isNote(path))
    .reduce((sum, [path, file]) => sum + passagesOf(path, file.content).length, 0);
}

/**
 * After a response that read or changed the memory: one step when the index is missing
 * or still filling, or when it follows an older commit and the memory has been quiet
 * for QUIET_MS (a request during a burst leaves it to a later one). Never throws:
 * search by keyword doesn't need it.
 */
export async function refreshAfter(semantic: Semantic, snapshot: () => Promise<Snapshot>, now = Date.now()): Promise<void> {
  try {
    const current = await snapshot();
    const state = await loadState(semantic.kv);
    if (state?.commit === current.commit && state.complete) return;
    if (state && state.commit !== current.commit && !isQuiet(current, now)) return;
    await refreshIndex(semantic, current, STEP_BACKGROUND);
  } catch (error) {
    console.warn("Could not bring the search index up to date", error);
  }
}

export type SemanticState = "off" | "unavailable" | "paused" | "filling" | "ready";

export interface SemanticStatus {
  state: SemanticState;
  /** Passages with a vector, and all the memory's passages. */
  indexed: number;
  total: number;
  /** When Workers AI last failed (state "paused"). */
  failedAt: string | null;
}

/** What Settings shows about search by meaning. */
export async function semanticStatus(
  kv: SemanticKV,
  snapshot: Snapshot,
  options: { enabled: boolean; available: boolean },
): Promise<SemanticStatus> {
  const total = passageCount(snapshot);
  if (!options.enabled) return { state: "off", indexed: 0, total, failedAt: null };
  if (!options.available) return { state: "unavailable", indexed: 0, total, failedAt: null };
  const [state, failedAt] = await Promise.all([loadState(kv), failedSince(kv)]);
  const indexed = state?.passages ?? 0;
  if (failedAt) return { state: "paused", indexed, total, failedAt };
  const ready = state && state.commit === snapshot.commit && state.complete;
  return { state: ready ? "ready" : "filling", indexed: ready ? indexed : Math.min(indexed, total), total, failedAt: null };
}

// ---- searching -----------------------------------------------------------------------------------

export interface MeaningHit {
  path: string;
  line: number;
  heading: string;
  /** Cosine similarity of the passage and the query, about 0 to 1. */
  score: number;
}

/** Which index this isolate's module memory holds, so the same vectors aren't copied in again. */
const loaded = new WeakMap<SearchEngine, string>();
const indexKey = (index: SemanticIndex) => `${index.header.commit}:${index.header.passages.length}:${index.header.complete}`;
/** The last index this isolate read, kept while the small state key says it is still current. */
let cachedIndex: { key: string; index: SemanticIndex } | undefined;

/** The index, from this isolate when the state key shows it hasn't changed since. */
async function currentIndex(kv: SemanticKV): Promise<SemanticIndex | null> {
  const state = await loadState(kv);
  if (!state) return null;
  const key = `${state.commit}:${state.passages}:${state.complete}`;
  if (cachedIndex?.key === key) return cachedIndex.index;
  const index = await loadIndex(kv);
  if (index) cachedIndex = { key: indexKey(index), index };
  return index;
}

function layoutOf(n: number) {
  const q = 0;
  const qBits = DIMS;
  const idx = qBits + WORDS * 4;
  const out = idx + n * 4;
  const bits = out + n * 4;
  const vectors = bits + n * WORDS * 4;
  return { q, qBits, idx, out, bits, vectors, end: vectors + n * DIMS };
}

/**
 * The passages nearest to the query vector, best passage per note: sign bits for all,
 * exact scores for the nearest RERANK and for every passage of the notes in `also`.
 */
export function searchIndex(
  engine: SearchEngine,
  index: SemanticIndex,
  query: ArrayLike<number>,
  options: { allow: (path: string) => boolean; also?: ReadonlySet<string> },
): MeaningHit[] {
  const n = index.header.passages.length;
  if (!n) return [];
  const layout = layoutOf(n);
  const memory = engine.memory;
  const missing = layout.end - memory.buffer.byteLength;
  if (missing > 0) memory.grow(Math.ceil(missing / 65536));
  if (loaded.get(engine) !== indexKey(index)) {
    const bytes = new Uint8Array(memory.buffer);
    bytes.set(new Uint8Array(index.bits.buffer, index.bits.byteOffset, n * WORDS * 4), layout.bits);
    bytes.set(new Uint8Array(index.vectors.buffer, index.vectors.byteOffset, n * DIMS), layout.vectors);
    loaded.set(engine, indexKey(index));
  }
  const q = quantize(query);
  new Int8Array(memory.buffer, layout.q, DIMS).set(q.q);
  new Uint32Array(memory.buffer, layout.qBits, WORDS).set(q.bits);

  engine.hamming(n, WORDS, layout.qBits, layout.bits, layout.out);
  const distance = new Int32Array(memory.buffer, layout.out, n);
  // The RERANK nearest allowed passages: count distances, then take those under the threshold.
  const allowed = index.header.passages.map(([path]) => options.allow(path));
  const counts = new Uint32Array(DIMS + 2);
  for (let i = 0; i < n; i++) if (allowed[i]) counts[Math.min(distance[i]!, DIMS)]!++;
  let limit = 0;
  for (let seen = 0; limit <= DIMS && seen + counts[limit]! < RERANK; limit++) seen += counts[limit]!;
  const chosen: number[] = [];
  for (let i = 0; i < n; i++) {
    if (!allowed[i]) continue;
    if (distance[i]! <= limit || options.also?.has(index.header.passages[i]![0])) chosen.push(i);
  }
  if (!chosen.length) return [];
  new Int32Array(memory.buffer, layout.idx, chosen.length).set(chosen);
  engine.dots(chosen.length, DIMS, layout.q, layout.idx, layout.vectors, layout.out);
  const dots = new Int32Array(memory.buffer, layout.out, chosen.length);

  const best = new Map<string, MeaningHit>();
  chosen.forEach((i, j) => {
    const [path, line, heading] = index.header.passages[i]!;
    const score = dots[j]! * q.scale * index.scales[i]!;
    const hit = best.get(path);
    if (!hit || score > hit.score) best.set(path, { path, line, heading, score });
  });
  return [...best.values()].sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
}

export interface HybridHit {
  path: string;
  /** About 0 to 1, higher is better. */
  score: number;
  snippet: string;
  /** Found by meaning only: no word of the query is in it. */
  byMeaning: boolean;
}

/** A few lines of a note from a passage's line, for a hit found by meaning. */
export function excerpt(content: string, line: number, max = 300): string {
  const text = stripMarkup(
    content
      .split("\n")
      .slice(line, line + 12)
      .map((l) => l.replace(/^\s*#{1,6}\s+/, "").replace(/^\s*(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s+)?/, "").replace(/^\s*>\s?/, "").trim())
      .filter(Boolean)
      .join(" · "),
  )
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/**
 * Keyword and meaning results as one ranking: similarity, plus a little for the keyword
 * score; only the notes close to the best one. The snippet is the passage that matched
 * (in a long notebook, the right entry), else the keyword window.
 */
export function combine(
  keyword: SearchHit[],
  meaning: MeaningHit[],
  contents: ReadonlyMap<string, string>,
  limit: number,
): HybridHit[] {
  const top = keyword[0]?.score || 1;
  const byPath = new Map<string, { kw: number; hit: SearchHit | null; cos: number | null; line: number }>();
  for (const hit of keyword) byPath.set(hit.path, { kw: hit.score / top, hit, cos: null, line: 0 });
  for (const hit of meaning) {
    const entry = byPath.get(hit.path);
    if (entry) {
      entry.cos = hit.score;
      entry.line = hit.line;
    } else byPath.set(hit.path, { kw: 0, hit: null, cos: hit.score, line: hit.line });
  }
  const ranked = [...byPath.entries()]
    .filter(([, e]) => e.kw > 0 || (e.cos ?? 0) >= FLOOR)
    .map(([path, e]) => ({ path, e, score: Math.round(((e.cos ?? 0) + KEYWORD_BOOST * e.kw) * 1000) / 1000 }))
    .sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
  const best = ranked[0]?.score ?? 0;
  // Snippets only for the hits returned: the keyword hit's when the note matched by its words alone.
  return ranked
    .filter((hit) => hit.score >= best - WINDOW)
    .slice(0, limit)
    .map(({ path, e, score }) => ({
      path,
      score,
      snippet: e.cos !== null && e.cos >= FLOOR ? excerpt(contents.get(path) ?? "", e.line) : e.hit?.snippet || excerpt(contents.get(path) ?? "", e.line),
      byMeaning: e.kw === 0,
    }));
}

/**
 * Search by keyword and by meaning together. Falls back to the keyword hits when the
 * index is missing or Workers AI can't be reached: `mode` says which one answered.
 */
export async function hybridSearch(
  semantic: Semantic,
  contents: ReadonlyMap<string, string>,
  query: string,
  keyword: SearchHit[],
  options: { allow: (path: string) => boolean; limit: number },
): Promise<{ mode: "hybrid" | "keyword"; hits: HybridHit[] }> {
  const asKeyword = () => ({
    mode: "keyword" as const,
    hits: keyword.slice(0, options.limit).map((h) => ({ path: h.path, score: h.score, snippet: h.snippet, byMeaning: false })),
  });
  try {
    if (await failedSince(semantic.kv)) return asKeyword();
    const index = await currentIndex(semantic.kv);
    if (!index || !index.header.passages.length) return asKeyword();
    const [vector] = await semantic.embed([query]);
    if (!vector) return asKeyword();
    const meaning = searchIndex(semantic.engine, index, vector, {
      allow: (path) => contents.has(path) && options.allow(path),
      also: new Set(keyword.map((h) => h.path)),
    });
    return { mode: "hybrid", hits: combine(keyword, meaning, contents, options.limit) };
  } catch (error) {
    console.warn("Search by meaning failed; keyword search answered alone.", error);
    return asKeyword();
  }
}
