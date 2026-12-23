/** A note cut into the passages that get a vector: its sections, and the entries of a lessons file or journal one by one. */

import { codeFence, headingOf, splitLines, weightOf } from "../text.ts";

/** Raise it whenever passagesOf cuts notes differently: every index built before is then rebuilt. */
export const PASSAGES_VERSION = 3;

/**
 * Passages group paragraphs and list items up to this size: one rule among five in a
 * section was lost in a single passage, while a lesson's few bullets still fit together.
 */
const MAX_CHARS = 800;

const MIN_CHARS = 12;

export interface PassageText {
  path: string;
  /** 0-based line where the passage starts (its heading, or its first paragraph). */
  line: number;
  heading: string;
  /** What gets embedded: the note's title and the heading, then the passage. */
  text: string;
}

/** A paragraph's lines joined, in pieces of up to MAX_CHARS: a long one is cut between its lines, a long line between its words. */
function pieces(paragraph: Array<{ line: number; text: string }>): Array<{ line: number; text: string }> {
  const out: Array<{ line: number; text: string }> = [];
  for (const { line, text } of paragraph) {
    const last = out[out.length - 1];
    if (last && last.text.length + 1 + text.length <= MAX_CHARS) {
      last.text += ` ${text}`;
      continue;
    }
    let rest = text;
    while (rest.length > MAX_CHARS) {
      const space = rest.lastIndexOf(" ", MAX_CHARS);
      const cut = space > MAX_CHARS / 2 ? space : MAX_CHARS;
      out.push({ line, text: rest.slice(0, cut) });
      rest = rest.slice(cut).trimStart();
    }
    out.push({ line, text: rest });
  }
  return out;
}

/** A note cut into passages: its introduction, then each ## and ### section, long ones in paragraphs. */
export function passagesOf(path: string, content: string): PassageText[] {
  const lines = splitLines(content);
  let title = path.replace(/\.md$/, "").split("/").pop() ?? path;
  const sections: Array<{ line: number; heading: string; body: Array<{ line: number; text: string }> }> = [];
  let current: (typeof sections)[number] = { line: 0, heading: "", body: [] };
  sections.push(current);
  const inCode = codeFence();
  lines.forEach((raw, i) => {
    const heading = inCode(raw) ? null : headingOf(raw);
    if (heading?.depth === 1 && sections.length === 1 && !current.body.some((b) => b.text.trim())) {
      title = heading.title || title;
      return;
    }
    if (heading?.title && (heading.depth === 2 || heading.depth === 3)) {
      current = { line: i, heading: heading.title, body: [] };
      sections.push(current);
      return;
    }
    current.body.push({ line: i, text: raw });
  });

  const out: PassageText[] = [];
  for (const section of sections) {
    // Paragraphs and top-level list items (a rule, a step), with the line each starts on.
    const paragraphs: Array<Array<{ line: number; text: string }>> = [];
    let open = false;
    for (const { line, text } of section.body) {
      if (!text.trim()) {
        open = false;
        continue;
      }
      if (!open || /^(?:[-*+]|\d+[.)])\s/.test(text)) paragraphs.push([]);
      open = true;
      paragraphs[paragraphs.length - 1]!.push({ line, text: text.trim() });
    }

    // Paragraphs grouped up to MAX_CHARS; a section's first group starts at its heading.
    const chunks: Array<{ line: number; parts: string[] }> = [];
    let size = 0;
    for (const p of paragraphs.flatMap(pieces)) {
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
      const body = chunk.parts.join("\n").replace(/[ \t]+/g, " ").trim();
      if (weightOf(body) >= MIN_CHARS) out.push({ path, line: chunk.line, heading: section.heading, text: `${prefix}\n${body}` });
    }
  }
  return out;
}
