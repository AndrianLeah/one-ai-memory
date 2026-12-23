/** A search result's text: in plain words, with the words that were looked for marked. Pure: Node tests it. */

import { fold, stripMarkup } from "../../src/text.ts";

/**
 * A snippet in plain words. The server's window keeps the note's Markdown (assistants read
 * it through memory_search), its lines joined with spaces: headings, quotes, bullets, task
 * boxes, links and emphasis go.
 */
export function plainSnippet(text: string): string {
  const words = text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(^|\s)(?:#{1,6}|>|[-*+])(?=\s)/g, "$1")
    .replace(/\[[ xX]\](?=\s)/g, "");
  return stripMarkup(words).replace(/\s+/g, " ").trim();
}

export interface Part {
  text: string;
  found: boolean;
}

/** The text cut where the query's words are, accents and case ignored: the parts joined are the text again. */
export function marked(text: string, query: string): Part[] {
  const whole = text.normalize("NFC");
  // Folded one character at a time: a letter can fold to none or to more than one, and `at` says where each comes from.
  const at: number[] = [];
  let folded = "";
  let from = 0;
  for (const character of whole) {
    const plain = fold(character);
    for (let i = 0; i < plain.length; i++) at.push(from);
    folded += plain;
    from += character.length;
  }
  at.push(whole.length);

  const found: Array<[number, number]> = [];
  for (const word of new Set(fold(query).split(/\s+/).filter((w) => w.length >= 2))) {
    for (let i = folded.indexOf(word); i !== -1; i = folded.indexOf(word, i + word.length)) found.push([at[i]!, at[i + word.length]!]);
  }
  found.sort((a, b) => a[0] - b[0]);

  const parts: Part[] = [];
  let done = 0;
  for (const [start, end] of found) {
    if (start < done || end <= start) continue; // overlapping words: the first one wins
    if (start > done) parts.push({ text: whole.slice(done, start), found: false });
    parts.push({ text: whole.slice(start, end), found: true });
    done = end;
  }
  if (done < whole.length) parts.push({ text: whole.slice(done), found: false });
  return parts;
}
