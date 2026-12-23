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

import type { MemoryKV } from "../kv.ts";
import { searchFiles, type SearchHit, summaryOf } from "../search.ts";
import type { Snapshot } from "../store.ts";
import { clip, plainText, splitLines, withoutMarker } from "../text.ts";
import { indexKey, type MeaningHit, searchIndex, type Semantic } from "./engine.ts";
import { passagesOf } from "./passages.ts";
import { failedSince, loadIndex, loadState, type SemanticIndex } from "./stored-index.ts";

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

/** The last index this isolate read, kept while the small state key says it is still current. */
let cachedIndex: { key: string; index: SemanticIndex } | undefined;

/** The index, from this isolate when the state key shows it hasn't changed since. */
async function currentIndex(kv: MemoryKV): Promise<SemanticIndex | null> {
  const state = await loadState(kv);
  if (!state) return null;
  const key = `${state.commit}:${state.passages}:${state.complete}`;
  if (cachedIndex?.key === key) return cachedIndex.index;
  const index = await loadIndex(kv);
  if (index) cachedIndex = { key: indexKey(index), index };
  return index;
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
  const lines = splitLines(content)
    .slice(line, line + 12)
    .map((l) => withoutMarker(l.replace(/^\s*#{1,6}\s+/, "")).replace(/^\s*>\s?/, "").trim())
    .filter(Boolean);
  return clip(plainText(lines.join(" · ")).replace(/\s+/g, " "), max);
}

type Files = Snapshot["files"];

/** The passage a hit found, where the note has it now: `line` is from the version in the index. */
function passageNow(path: string, content: string, hit: MeaningHit): string {
  const found = passagesOf(path, content).find((passage) => passage.heading === hit.heading);
  return (found && excerpt(content, found.line)) || (summaryOf(content) ?? excerpt(content, 0));
}

/**
 * Keyword and meaning results as one ranking: similarity, plus a little for the keyword
 * score; only the notes close to the best one. The snippet is the passage that matched
 * (in a long notebook, the right entry), else the keyword window. A note the index doesn't
 * have as it is now (`indexed` false: saved since its last step) can't be left out for a low
 * similarity: the words found in it place it next to the best ones.
 */
export function combine(
  keyword: SearchHit[],
  meaning: MeaningHit[],
  files: Files,
  options: { limit: number; indexed: (path: string) => boolean },
): HybridHit[] {
  const top = keyword[0]?.score || 1;
  const nearest = meaning[0]?.score ?? 0;
  const byPath = new Map<string, { words: SearchHit | null; meaning: MeaningHit | null }>();
  for (const hit of keyword) byPath.set(hit.path, { words: hit, meaning: null });
  for (const hit of meaning) byPath.set(hit.path, { words: byPath.get(hit.path)?.words ?? null, meaning: hit });
  const ranked = [...byPath.entries()]
    .filter(([, e]) => e.words || (e.meaning?.score ?? 0) >= FLOOR)
    .map(([path, e]) => {
      const kw = e.words ? e.words.score / top : 0;
      const similar = e.meaning?.score ?? 0;
      const near = e.words && !options.indexed(path) ? Math.max(similar, nearest - WINDOW * (1 - kw)) : similar;
      return { path, e, score: Math.round((near + KEYWORD_BOOST * kw) * 1000) / 1000 };
    })
    .sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
  const best = ranked[0]?.score ?? 0;
  // Snippets only for the hits returned.
  return ranked
    .filter((hit) => hit.score >= best - WINDOW || (hit.e.words && !options.indexed(hit.path)))
    .slice(0, options.limit)
    .map(({ path, e, score }) => {
      const content = files[path]?.content ?? "";
      const byPassage = e.meaning && e.meaning.score >= FLOOR ? (options.indexed(path) ? excerpt(content, e.meaning.line) : e.words?.snippet || passageNow(path, content, e.meaning)) : "";
      return { path, score, snippet: byPassage || e.words?.snippet || (summaryOf(content) ?? excerpt(content, 0)), byMeaning: !e.words };
    });
}

/** The notes near a query's meaning, or null when the index is missing or Workers AI can't be reached. */
async function byMeaning(
  semantic: Semantic,
  query: string,
  options: { visible: (path: string) => boolean; also: ReadonlySet<string> },
): Promise<{ hits: MeaningHit[]; versions: Record<string, string> } | null> {
  try {
    if (await failedSince(semantic.kv)) return null;
    const index = await currentIndex(semantic.kv);
    if (!index || !index.header.passages.length) return null;
    const [vector] = await semantic.embed([query]);
    return { hits: searchIndex(semantic.engine, index, vector!, { allow: options.visible, also: options.also }), versions: index.header.files };
  } catch (error) {
    console.warn("Search by meaning failed; answering by keyword", error);
    return null;
  }
}

/**
 * Searches the notes a reader sees, by keyword and, given `semantic`, by meaning too; by keyword
 * alone when the index is missing or Workers AI can't be reached (`mode` says which one answered).
 * Without `semantic`, a query with no real word is an error, as in searchFiles.
 */
export async function searchMemory(
  semantic: Semantic | null,
  files: Files,
  query: string,
  options: { visible?: (path: string) => boolean; limit: number },
): Promise<{ mode: "hybrid" | "keyword"; hits: HybridHit[] }> {
  const visible = (path: string) => path in files && (options.visible?.(path) ?? true);
  const contents = new Map(Object.entries(files).flatMap(([path, file]) => (visible(path) ? [[path, file.content] as const] : [])));
  let keyword: SearchHit[] = [];
  try {
    keyword = searchFiles(contents, query, { limit: 25 });
  } catch (error) {
    if (!semantic) throw error; // else its meaning may still be understood
  }
  const meaning = semantic && (await byMeaning(semantic, query, { visible, also: new Set(keyword.map((hit) => hit.path)) }));
  if (!meaning) {
    return { mode: "keyword", hits: keyword.slice(0, options.limit).map(({ path, score, snippet }) => ({ path, score, snippet, byMeaning: false })) };
  }
  const indexed = (path: string) => meaning.versions[path] === files[path]?.version;
  return { mode: "hybrid", hits: combine(keyword, meaning.hits, files, { limit: options.limit, indexed }) };
}
