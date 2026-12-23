/** Keeps the index in step with the memory, a few passages at a time, and says how far it is. */

import type { SemanticStatus } from "../api-types.ts";
import { sha256Hex } from "../bytes.ts";
import type { MemoryKV } from "../kv.ts";
import type { Snapshot } from "../store.ts";
import type { Semantic } from "./engine.ts";
import { PASSAGES_VERSION, passagesOf } from "./passages.ts";
import { failedSince, FORMAT, type IndexState, loadIndex, loadState, markFailed, saveIndex, saveState, type SemanticIndex } from "./stored-index.ts";
import { DIMS, MODEL, quantize, type Quantized, WORDS } from "./vectors.ts";

/** Passages embedded per step after a request, and per step while the index fills from Settings. */
const STEP_BACKGROUND = 32;

export const STEP_FILL = 64;

/**
 * How long the memory stays unchanged before the index follows it. An assistant saves
 * a few notes seconds apart when it wraps up, and a step after every save would cost
 * two KV writes each time, on a free plan that allows 1,000 a day.
 */
export const QUIET_MS = 2 * 60_000;

/** A passage's key in the index: 12 bytes of its text's sha256, in hex. */
const hashOf = async (text: string): Promise<string> => (await sha256Hex(text)).slice(0, 24);

const isNote = (path: string) => /\.md$/i.test(path);

/**
 * One step towards an index of this snapshot: reuses every vector it can (same
 * file version, or the same passage text elsewhere), embeds at most `step` new
 * passages, and stores the result. Returns the index's state after the step.
 */
export async function refreshIndex(semantic: Semantic, snapshot: Snapshot, step: number): Promise<IndexState> {
  const { kv, embed } = semantic;
  const old = await loadIndex(kv);
  if (old && old.header.commit === snapshot.commit && old.header.complete) {
    // The last step may have stopped between the index and its state: search and Settings read the state.
    const saved = await loadState(kv);
    return saved?.commit === snapshot.commit && saved.complete && saved.passages === old.header.passages.length ? saved : saveState(kv, old);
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
      await markFailed(kv, error);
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
  return saveIndex(kv, index);
}

/** Whether the memory has stayed unchanged for QUIET_MS; a snapshot without a date counts as quiet. */
function isQuiet(snapshot: Snapshot, now: number): boolean {
  const changed = Date.parse(snapshot.at ?? "");
  return Number.isNaN(changed) || now - changed >= QUIET_MS;
}

/** How many passages the memory has, for the progress shown while the index fills. */
function passageCount(snapshot: Snapshot): number {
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

/** What Settings shows about search by meaning. */
export async function semanticStatus(
  kv: MemoryKV,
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
