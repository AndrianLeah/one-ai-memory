/** Input checks shared by every tool: paths, sizes, secrets, one-line text. */

import { byteSize } from "./bytes.ts";

export const MAX_FILE_BYTES = 200_000;
/** The longest a rule's line may be, When and Why included: a longer one is refused, never cut. */
export const MAX_RULE_LENGTH = 600;
const MAX_PATH_LENGTH = 200;
const MAX_DEPTH = 6;

/** An error whose message is safe and useful to show to the AI client. */
export class MemoryError extends Error {
  override name = "MemoryError";
}

/**
 * Normalizes a memory path: relative, forward slashes, no hidden or parent
 * segments, Markdown only. A missing extension becomes ".md".
 */
export function normalizePath(input: string): string {
  let path = input.normalize("NFC").trim().replace(/^\/+/, "");
  if (!path) throw new MemoryError("The path is empty.");
  if (path.includes("\\")) throw new MemoryError("Use forward slashes (/) in paths.");
  if (path.length > MAX_PATH_LENGTH) throw new MemoryError(`Paths are limited to ${MAX_PATH_LENGTH} characters.`);
  const segments = path.split("/");
  if (segments.length > MAX_DEPTH) throw new MemoryError(`Paths are limited to ${MAX_DEPTH} levels of folders.`);
  for (const segment of segments) {
    if (!segment || segment === "." || segment === "..") {
      throw new MemoryError(`Invalid path "${input}": empty, "." or ".." segment.`);
    }
    if (segment.startsWith(".")) throw new MemoryError("Hidden files and folders (starting with '.') are not allowed.");
    if (!/^[\p{L}\p{N} _.()-]+$/u.test(segment)) {
      throw new MemoryError(`Invalid characters in "${segment}". Use letters, digits, spaces and . _ - ( ).`);
    }
  }
  const last = segments[segments.length - 1]!;
  if (!/\.md$/i.test(last)) {
    if (/\.[A-Za-z0-9]{1,5}$/.test(last)) throw new MemoryError("Only Markdown (.md) files can be stored.");
    path += ".md";
  }
  return path;
}

/** Normalizes an optional folder filter ("progetti", "progetti/") to "progetti/". */
export function normalizePrefix(input: string | undefined): string {
  if (!input) return "";
  const prefix = input.normalize("NFC").trim().replace(/^\/+/, "").replace(/\/+$/, "");
  if (!prefix) return "";
  if (prefix.split("/").some((s) => s === ".." || s === ".")) throw new MemoryError("Invalid folder.");
  return `${prefix}/`;
}

/** Luhn checksum, used by payment card numbers. */
function luhnValid(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

/** IBAN check digits (ISO 13616, mod 97). */
function ibanValid(iban: string): boolean {
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const char of rearranged) {
    const value = /\d/.test(char) ? char : String(char.charCodeAt(0) - 55);
    for (const digit of value) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}

const CF_ODD = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 10, 22, 25, 24, 23];

/** Italian tax code (codice fiscale) check character. */
function codiceFiscaleValid(code: string): boolean {
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    const char = code[i]!;
    const index = /\d/.test(char) ? Number(char) : char.charCodeAt(0) - 65;
    sum += i % 2 === 0 ? CF_ODD[index]! : index;
  }
  return String.fromCharCode(65 + (sum % 26)) === code[15];
}

const anyMatch = (text: string, pattern: RegExp, valid: (match: string) => boolean) =>
  [...text.matchAll(pattern)].some((m) => valid(m[0]));

/**
 * Things that must never reach the memory: if the repository leaks, nothing
 * sensitive should leak with it. Structured data is checked with its checksum
 * to avoid false alarms; free-text sensitive data (health, other people's
 * details) cannot be detected reliably and is covered by the usage rules.
 */
const SENSITIVE: ReadonlyArray<readonly [string, (text: string) => boolean]> = [
  ["a private key", (t) => /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(t)],
  ["a GitHub token", (t) => /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/.test(t)],
  ["a One AI Memory token", (t) => /\boam_[A-Za-z0-9_-]{40,}/.test(t)],
  ["an OpenAI/Anthropic-style API key", (t) => /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}/.test(t)],
  ["an AWS access key", (t) => /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/.test(t)],
  ["a Google API key", (t) => /\bAIza[0-9A-Za-z_-]{35}\b/.test(t)],
  ["a Slack token", (t) => /\bxox[abposr]-[A-Za-z0-9-]{10,}/.test(t)],
  ["a Stripe live key", (t) => /\b[rs]k_live_[A-Za-z0-9]{20,}/.test(t)],
  ["a JSON Web Token", (t) => /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/.test(t)],
  ["a password", (t) => /\b(?:password|passwd|pwd|parola chiave)\s*[:=]\s*(?=\S*\d)(?=\S*[A-Za-z])\S{6,}/i.test(t)],
  [
    "a payment card number",
    (t) =>
      anyMatch(t, /\b[3-6](?:[ -]?\d){12,18}\b/g, (m) => {
        const digits = m.replace(/\D/g, "");
        return digits.length >= 13 && digits.length <= 19 && luhnValid(digits);
      }),
  ],
  [
    "an IBAN",
    (t) =>
      // Case-sensitive on purpose: IBANs are written in capitals, ordinary prose is not.
      anyMatch(t, /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,30}\b/g, (m) => {
        const iban = m.replace(/ /g, "");
        return iban.length >= 15 && iban.length <= 34 && ibanValid(iban);
      }),
  ],
  [
    "an Italian tax code (codice fiscale)",
    (t) =>
      anyMatch(
        t,
        /\b[A-Z]{6}[\dLMNP-V]{2}[ABCDEHLMPRST][\dLMNP-V]{2}[A-Z][\dLMNP-V]{3}[A-Z]\b/g,
        codiceFiscaleValid,
      ),
  ],
];

/** Returns what kind of secret or sensitive data the text seems to contain, or null. */
export function findSecret(text: string): string | null {
  for (const [kind, detect] of SENSITIVE) if (detect(text)) return kind;
  return null;
}

/**
 * Guardrail with a human override: refuses by default and tells the assistant
 * to warn the user; if the user then insists, `allow` lets the write through
 * and the detected kind is returned so the commit can record the override.
 */
export function checkSensitive(parts: ReadonlyArray<readonly [where: string, text: string]>, allow: boolean): string | null {
  for (const [where, text] of parts) {
    const kind = findSecret(text);
    if (!kind) continue;
    if (allow) return kind;
    throw new MemoryError(
      `Refused: the ${where} seems to contain ${kind}. Tell the user what was detected and why it is risky: this memory ` +
        "is readable by every connected assistant, and by anyone if the repository leaked. Suggest saving only where it " +
        "is kept instead (e.g. 'in the password manager'). Only if the user then explicitly insists, retry with " +
        "allow_sensitive: true. Never set it on your own.",
    );
  }
  return null;
}

export function assertNoSecret(text: string, where: string): void {
  const kind = findSecret(text);
  if (kind) {
    throw new MemoryError(
      `Refused: the ${where} seems to contain ${kind}. Secrets and sensitive personal data must never be stored in ` +
        "shared memory. Remove it; if useful, write only where it is kept (e.g. 'in the password manager').",
    );
  }
}

export function assertSize(content: string): void {
  const bytes = new TextEncoder().encode(content).byteLength;
  if (bytes > MAX_FILE_BYTES) {
    throw new MemoryError(`The file would be ${bytes} bytes; the limit is ${MAX_FILE_BYTES}. Split it into smaller files.`);
  }
}

/** The size per note the owner sets in Settings (below MAX_FILE_BYTES): past it a note needs care, or is refused. */
export const NOTE_LIMIT_DEFAULT = 16 * 1024;
export const NOTE_LIMIT_MIN = 1024;

/** A size in KB with at most one decimal: "16 KB", "18.2 KB". */
export const formatKb = (bytes: number) => `${Math.round((bytes / 1024) * 10) / 10} KB`;

/**
 * The owner's limit per note, when Settings refuses past it: a write may not take a note past the
 * limit, nor make one already past it bigger, so splitting an oversized note stays possible.
 */
export function assertNoteLimit(path: string, content: string, before: string | undefined, limit: number): void {
  const bytes = byteSize(content);
  if (bytes <= limit || (before !== undefined && bytes <= byteSize(before))) return;
  throw new MemoryError(
    `Refused: "${path}" would be ${formatKb(bytes)}, and the owner of this memory limits notes to ${formatKb(limit)}. ` +
      "Split it: move the rarely needed parts into a note of their own, linked from it, then retry.",
  );
}

/** Collapses text to a single printable line, whatever its length. */
export function singleLine(text: string): string {
  return text.replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, " ").replace(/\s+/g, " ").trim();
}

/** Collapses text to a single printable line of at most `max` characters. */
export function oneLine(text: string, max: number): string {
  const line = singleLine(text);
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}
