/** The nearest passages to a query, with the WebAssembly module of scripts/search-wasm.mjs. */

import type { MemoryKV } from "../kv.ts";
import type { SemanticIndex } from "./stored-index.ts";
import { DIMS, type Embed, quantize, WORDS } from "./vectors.ts";

/** The exports of src/search.wasm. */
export interface SearchEngine {
  memory: WebAssembly.Memory;
  hamming(n: number, words: number, q: number, bits: number, out: number): void;
  dots(count: number, dims: number, q: number, idx: number, vectors: number, out: number): void;
}

export function engineOf(module: WebAssembly.Module): SearchEngine {
  return new WebAssembly.Instance(module, {}).exports as unknown as SearchEngine;
}

/** What the Worker's entry provides: the compiled module and Workers AI. */
export interface SemanticDeps {
  engine: SearchEngine;
  embed: Embed;
}

export interface Semantic extends SemanticDeps {
  kv: MemoryKV;
}

export interface MeaningHit {
  path: string;
  line: number;
  heading: string;
  /** Cosine similarity of the passage and the query, about 0 to 1. */
  score: number;
}

/** How many nearest passages (by sign bits) get an exact score. */
const RERANK = 30;

/** Which index this isolate's module memory holds, so the same vectors aren't copied in again. */
const loaded = new WeakMap<SearchEngine, string>();

export const indexKey = (index: SemanticIndex) => `${index.header.commit}:${index.header.passages.length}:${index.header.complete}`;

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
