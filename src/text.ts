/**
 * Text helpers shared by the server and the web interface: pure functions without
 * dependencies.
 *
 * A note may end its lines with LF or, written on Windows, with CRLF (a lone CR ends one too, as
 * Markdown has it). Read its lines with splitLines, and change them with editLines, which writes them back with the note's own
 * ending: never `split("\n")`, which leaves a "\r" that patterns ending in `$` don't match
 * (test/line-endings.test.ts checks both).
 */

export const splitLines = (text: string): string[] => text.split(/\r\n?|\n/);

/** The line ending a note uses: CRLF as soon as one line has it. */
export const eolOf = (text: string): "\r\n" | "\n" => (text.includes("\r\n") ? "\r\n" : "\n");

/** A note with its lines changed in place by `edit`, written back with the note's own line ending. */
export function editLines(content: string, edit: (lines: string[]) => void): string {
  const lines = splitLines(content);
  edit(lines);
  return lines.join(eolOf(content));
}

/** Text to match as written inside a regular expression. */
export const escapeRegex = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Words as one alternation for a regular expression, longest first, so "why not" wins over "why". */
export const anyOf = (words: Iterable<string>): string => [...new Set(words)].sort((a, b) => b.length - a.length).map(escapeRegex).join("|");

/**
 * Lowercase and without diacritics, so "perche" finds "perché". Only the accents of alphabets go:
 * a Japanese voicing mark makes another letter (ガ is not カ), and Korean syllables stay whole.
 */
export const fold = (text: string): string => text.normalize("NFD").replace(/[\u0300-\u036f]+/g, "").normalize("NFC").toLowerCase();

/** A name with its accents in one form, for any check on it: macOS and some programs write "è" as two characters. */
export const composed = (name: string): string => name.normalize("NFC");

/** Letters and digits joined by hyphens, folded: "Prossimi passi" → "prossimi-passi". */
export const slug = (text: string): string => fold(text).replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");

/** A character of a language written without spaces between words, or in syllables (Korean). */
const CJK = "[\\p{sc=Han}\\p{sc=Hiragana}\\p{sc=Katakana}\\p{sc=Hangul}ー]";
const WORDS = new RegExp(`${CJK}+|(?:(?!${CJK})[\\p{L}\\p{N}])+`, "gu");
const CJK_CHARACTERS = new RegExp(CJK, "gu");

/** The folded words of a text that say something: from three letters up, and pairs of characters where words have no spaces. */
export function wordsOf(text: string): Set<string> {
  const words = new Set<string>();
  for (const [word] of fold(text).matchAll(WORDS)) {
    const characters = [...word];
    if (!CJK_CHARACTERS.test(word)) {
      if (characters.length >= 3) words.add(word);
    } else if (characters.length === 1) words.add(word);
    else characters.slice(1).forEach((character, i) => words.add(characters[i]! + character));
    CJK_CHARACTERS.lastIndex = 0;
  }
  return words;
}

/** How long a text is in letters: a Chinese, Japanese or Korean character says about as much as three. */
export const weightOf = (text: string): number => text.length + 2 * (text.match(CJK_CHARACTERS)?.length ?? 0);

/** At most `max` characters, the last one "…" when something was cut. */
export const clip = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** Collapses text to a single printable line, whatever its length. */
export const singleLine = (text: string): string => text.replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, " ").replace(/\s+/g, " ").trim();

/** Collapses text to a single printable line of at most `max` characters. */
export const oneLine = (text: string, max: number): string => clip(singleLine(text), max);

/**
 * Text without Markdown's emphasis and code marks: asterisks and backticks go, an
 * underscore goes only where it opens or closes emphasis ("_logs_"), never inside a
 * word ("memory_append", "snake_case").
 */
export const stripMarkup = (text: string): string => text.replace(/[*`]/g, "").replace(/(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, "");

/** A line of Markdown as plain text: no emphasis, and a link's words instead of the link. */
export const plainText = (text: string): string => stripMarkup(text).replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").trim();

/** A list item's marker with the space around it, at any depth: "- ", "1. ", "  * ". */
export const LIST_MARKER = /^\s*(?:[-*+]|\d+[.)])\s+/;

/** A list item without its marker ("- ", "1. ") and, for a task, its checkbox. */
export const withoutMarker = (line: string): string => line.replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/, "");

/** The columns a piece of a line takes from its start: a tab goes to the next multiple of four, as in Markdown. */
const columnsOf = (text: string): number => [...text].reduce((n, character) => (character === "\t" ? n + 4 - (n % 4) : n + 1), 0);

/** How far in a line starts, in columns. */
export const indentOf = (line: string): number => columnsOf(/^\s*/.exec(line)![0]);

/** A line that only draws a horizontal rule: "---", "* * *", "___". */
export const isThematicBreak = (line: string): boolean => /^ {0,3}(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/.test(line);

/** A line of a code block: the one that opens it, or any other, the closing one included. */
export type CodeLine = "opens" | "inside";

const FENCE = /^\s*(`{3,}|~{3,})(.*)$/;

/**
 * Follows a note's lines in order and says of each whether it is code, in a fenced block. As in
 * CommonMark, a block opens with three marks or more (text in the same marks on one line opens
 * nothing), also right after a list marker ("- ```sh"), and closes with the same mark, at least as
 * many times; a block nobody closed ends with the list item it is in, or with the note.
 */
export function codeFence(): (line: string) => CodeLine | null {
  /** The open block's marks, and where the text of the list item that holds it starts (0: no item does). */
  let open: { marks: string; within: number } | null = null;
  /** Where the text of each list item we are in starts, the outermost first. */
  let items: number[] = [];
  /** The line before is text that this one may go on with, from wherever it starts. */
  let paragraph = false;
  return (line) => {
    const indent = indentOf(line);
    if (open) {
      if (!line.trim()) return "inside";
      if (indent >= open.within) {
        const [, marks = "", rest = ""] = FENCE.exec(line) ?? [];
        if (marks.startsWith(open.marks) && !rest.trim()) open = null;
        return "inside";
      }
      open = null;
    }
    if (!line.trim()) {
      paragraph = false;
      return null;
    }
    let text = line;
    const markers: number[] = [];
    for (let marker; !isThematicBreak(text) && (marker = LIST_MARKER.exec(text)); text = text.slice(marker[0].length)) {
      markers.push(columnsOf(line.slice(0, line.length - text.length + marker[0].length)));
    }
    const [, marks = "", rest = ""] = FENCE.exec(text) ?? [];
    const opens = marks !== "" && !(marks[0] === "`" && rest.includes("`"));
    const plain = !markers.length && !opens && !headingOf(line) && !isThematicBreak(line);
    if (!(plain && paragraph)) items = [...items.filter((start) => start <= indent), ...markers];
    paragraph = !opens && (plain || markers.length > 0);
    if (!opens) return null;
    open = { marks, within: items.at(-1) ?? 0 };
    return "opens";
  };
}

/** A note without its code, in blocks or inline, for what is written as text only. */
export function withoutCode(content: string): string {
  const inCode = codeFence();
  return splitLines(content)
    .map((line) => (inCode(line) ? "" : line.replace(/(`+)(?!`).*?(?<!`)\1(?!`)/g, " ")))
    .join("\n");
}

/** A Markdown heading's depth and its title ("## Title ##", but "C#" keeps its mark); null for any other line. */
export function headingOf(line: string): { depth: number; title: string } | null {
  const match = /^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/.exec(line);
  return match && { depth: match[1]!.length, title: stripMarkup(match[2]!).trim() };
}

/** The depth of the heading a line makes of the paragraph it is right under ("===" of the first, "---" of the second); null for any other line. */
export function underlineOf(line: string): 1 | 2 | null {
  const mark = /^ {0,3}(?:(=+)|-+)[ \t]*$/.exec(line);
  return mark && (mark[1] ? 1 : 2);
}
