/** Lessons and journals as a list of entries, newest first. Pure: Node tests it. */

import { clip, splitLines, stripMarkup, withoutMarker } from "../../src/text.ts";
import { withoutProblemLabel } from "../../src/vocabulary.ts";

export interface NotebookEntry {
  /** Its heading's 0-based line in the note. */
  line: number;
  title: string;
  date: string | null;
  author: string | null;
  body: string;
}

/** "### npm fails · 2026-12-03 · Claude" (a title, then the date memory_append writes); older entries have no title. */
export function parseNotebook(content: string): { preamble: string; entries: NotebookEntry[] } {
  const lines = splitLines(content);
  const starts = lines.flatMap((line, i) => (/^###\s/.test(line) ? [i] : []));
  const entries = starts.map((start, k) => {
    const parts = lines[start]!.replace(/^###\s+/, "").split(" · ").map((part) => part.trim());
    const at = parts.findIndex((part) => /^\d{4}-\d{2}-\d{2}$/.test(part));
    const own = lines.slice(start + 1, starts[k + 1] ?? lines.length);
    const named = at > 0 ? parts.slice(0, at).join(" · ") : at < 0 ? parts.join(" · ") : "";
    const firstLine = own.find((line) => line.trim()) ?? "";
    return {
      line: start,
      title: named || clip(stripMarkup(withoutProblemLabel(withoutMarker(firstLine))), 90) || "…",
      date: at >= 0 ? parts[at]! : null,
      author: at >= 0 ? parts.slice(at + 1).join(" · ") || null : null,
      body: own.join("\n").trim(),
    };
  });
  return { preamble: lines.slice(0, starts[0] ?? lines.length).join("\n"), entries: entries.reverse() };
}
