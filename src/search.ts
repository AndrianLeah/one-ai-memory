/** Accent- and case-insensitive keyword search over the memory files. */

import { MemoryError } from "./guard.ts";
import { LAYOUTS } from "./layouts.ts";
import { remembered } from "./memo.ts";

export interface SearchHit {
  path: string;
  score: number;
  snippet: string;
}

/** Lowercase and strip diacritics, so "perche" finds "perché". */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase();
}

/**
 * English and Italian words that say nothing about a note, folded like the query: in
 * "in che lingua devo rispondere?" only "lingua devo rispondere" should count.
 */
const STOPWORDS = new Set(
  (
    "a an the of to in on at for and or nor is are was were be been being it its this that these those with by from as do does did " +
    "how what which where when who whom whose why can could should would will shall may might must i me my mine you your yours he him his " +
    "she her hers we us our they them their there here not no but if then than so into onto about over under up out off all any some " +
    "just also too very only own same such both each few more most other again once " +
    "il lo la gli le un uno una di da con su per tra fra ed od che chi cui come dove quando quale quali quanto quanta cosa ci si mi ti vi " +
    "ne non sono era erano essere ho hai ha abbiamo hanno del dello della dei degli delle al allo alla ai agli alle dal dallo dalla dai " +
    "dagli dalle nel nello nella nei negli nelle sul sullo sulla sui sugli sulle col coi questo questa questi queste quello quella quelli " +
    "quelle mio mia miei mie tuo tua tuoi tue suo sua suoi sue nostro nostra vostro vostra loro anche ma se poi piu molto perche"
  ).split(" "),
);

export function queryTerms(query: string): string[] {
  const terms = [
    ...new Set(
      fold(query)
        .split(/[^\p{L}\p{N}]+/u)
        .filter((t) => t.length >= 2),
    ),
  ];
  // A query made only of such words ("il", "the who") is searched as written.
  const meaningful = terms.filter((t) => !STOPWORDS.has(t));
  return (meaningful.length ? meaningful : terms).slice(0, 12);
}

/** First Markdown heading, or else the first non-empty line. */
export const titleOf = remembered((content: string): string => {
  const lines = content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const heading = lines.find((l) => /^#{1,6}\s/.test(l));
  return (heading ?? lines[0] ?? "").replace(/^#{1,6}\s+/, "").slice(0, 100);
});

/** `of(text, max)`, remembered per text for each `max` the callers use. */
function rememberedPerMax<T>(of: (text: string, max: number) => T): (text: string, max: number) => T {
  const byMax = new Map<number, (text: string) => T>();
  return (text, max) => {
    let remember = byMax.get(max);
    if (!remember) byMax.set(max, (remember = remembered((t) => of(t, max))));
    return remember(text);
  };
}

/**
 * Text without Markdown's emphasis and code marks: asterisks and backticks go, an
 * underscore goes only where it opens or closes emphasis ("_logs_"), never inside a
 * word ("memory_append", "snake_case").
 */
export function stripMarkup(text: string): string {
  return text.replace(/[*`]/g, "").replace(/(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, "");
}

const plainLine = (line: string) =>
  stripMarkup(line.replace(/^\s*(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s+)?/, "").replace(/^\d{4}-\d{2}-\d{2}\s*[:·-]\s*/, ""))
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .trim();

/** The one line under a note's title that says what it is, when it has one. */
export function summaryOf(content: string, max = 140): string | null {
  return summaries(content, max);
}

const summaries = rememberedPerMax((content: string, max: number): string | null => {
  const lines = content.split(/\r?\n/);
  const title = lines.findIndex((l) => /^#\s/.test(l));
  if (title < 0) return null;
  for (const line of lines.slice(title + 1)) {
    if (!line.trim()) continue;
    if (/^(?:#{1,6}\s|[-*+>|]|\d+\.\s|```)/.test(line.trim())) return null;
    const text = plainLine(line);
    return text ? (text.length > max ? `${text.slice(0, max - 1)}…` : text) : null;
  }
  return null;
});

/** A "Status" heading, in any language the memory can be written in. */
const STATUS = new RegExp(
  `^##\\s+(?:${[...new Set(Object.values(LAYOUTS).map((layout) => layout.headings.status))]
    .map((title) => title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|")})(?![\\p{L}\\p{N}])`,
  "iu",
);

/** The first line of a note's Status section ("## Status", "## Stato"), for the library. */
export function statusOf(content: string, max = 90): string | null {
  return statuses(content, max);
}

const statuses = rememberedPerMax((content: string, max: number): string | null => {
  const lines = content.split(/\r?\n/);
  const start = lines.findIndex((l) => STATUS.test(l));
  if (start < 0) return null;
  for (const line of lines.slice(start + 1)) {
    if (/^#{1,2}\s/.test(line)) return null;
    if (!line.trim() || /^#{3,6}\s/.test(line) || /^>/.test(line.trim())) continue;
    const text = plainLine(line);
    if (text) return text.length > max ? `${text.slice(0, max - 1)}…` : text;
  }
  return null;
});

/** A note's folded text and folded title, for searchFiles. */
const searchable = remembered((content: string) => ({ body: fold(content), title: fold(titleOf(content)) }));

function count(haystack: string, needle: string, cap: number): number {
  let n = 0;
  for (let i = haystack.indexOf(needle); i !== -1 && n < cap; i = haystack.indexOf(needle, i + needle.length)) n++;
  return n;
}

const bitCount = (mask: number) => {
  let n = 0;
  for (let m = mask; m; m &= m - 1) n++;
  return n;
};

/**
 * The three-line window that holds the most distinct query terms. `body` is the note
 * already folded (folding keeps the line breaks, so its lines are the note's): each
 * line's terms are found once, as bits, instead of folding and joining every window.
 */
function snippetFor(content: string, body: string, terms: string[], maxLength: number): string {
  const lines = content.split(/\r?\n/);
  let folded = body.split(/\r?\n/);
  if (folded.length !== lines.length) folded = lines.map(fold);
  const masks = new Uint16Array(lines.length + 2); // padded: masks[i + 1] is line i
  for (let i = 0; i < folded.length; i++) {
    const line = folded[i]!;
    if (!line) continue;
    let mask = 0;
    for (let t = 0; t < terms.length; t++) if (line.includes(terms[t]!)) mask |= 1 << t;
    masks[i + 1] = mask;
  }
  let best = -1;
  let bestHits = 0;
  for (let i = 0; i < lines.length; i++) {
    const window = masks[i]! | masks[i + 1]! | masks[i + 2]!;
    if (!window) continue;
    const hits = bitCount(window);
    if (hits > bestHits) {
      bestHits = hits;
      best = i;
    }
  }
  if (best === -1) return "";
  const around = lines.slice(Math.max(0, best - 1), best + 2).join(" ").replace(/\s+/g, " ").trim();
  return around.length > maxLength ? `${around.slice(0, maxLength - 1)}…` : around;
}

export function searchFiles(
  files: ReadonlyMap<string, string>,
  query: string,
  options: { prefix?: string; limit?: number } = {},
): SearchHit[] {
  const terms = queryTerms(query);
  if (terms.length === 0) throw new MemoryError("The query needs at least one word of two or more letters.");
  const phrase = fold(query).replace(/\s+/g, " ").trim();
  const hits: Array<{ path: string; score: number; content: string; body: string }> = [];

  for (const [path, content] of files) {
    if (options.prefix && !path.startsWith(options.prefix)) continue;
    const { body, title } = searchable(content);
    const foldedPath = fold(path);
    let score = 0;
    let matched = 0;
    for (const term of terms) {
      const inBody = count(body, term, 20);
      const inPath = foldedPath.includes(term);
      const inTitle = title.includes(term);
      if (inBody || inPath) matched++;
      score += Math.min(inBody, 10) + (inPath ? 6 : 0) + (inTitle ? 4 : 0);
    }
    if (matched === 0) continue;
    score *= matched / terms.length;
    if (matched === terms.length) score *= 2;
    if (terms.length > 1 && body.includes(phrase)) score += 10;
    hits.push({ path, score: Math.round(score * 10) / 10, content, body });
  }

  // A snippet is made when it is read: search by meaning keeps only a few of these hits,
  // and shows its own excerpt for most of them. Making all of them cost more CPU than the search.
  hits.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
  return hits.slice(0, options.limit ?? 10).map((h) => {
    let snippet: string | undefined;
    return {
      path: h.path,
      score: h.score,
      get snippet() {
        return (snippet ??= snippetFor(h.content, h.body, terms, 300));
      },
    };
  });
}
