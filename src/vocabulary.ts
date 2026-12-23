/**
 * What the memory's own words mean, in any language it can be written in: its folders and
 * special files, its section headings, and the "When: … Why: …" at the end of a rule.
 * Everything comes from src/layouts.ts, and the server and the web interface both read notes
 * through this module: neither has a list of words of its own.
 */

import { CONTEXT_FILE, type Field, type Lang, type Layout, LAYOUTS, MEMORY_LANGS } from "./layouts.ts";
import { anyOf, composed, fold } from "./text.ts";

const LANGUAGES = Object.values(LAYOUTS);

/** The edges of a word in any alphabet: \b knows only ASCII letters. */
const WORD_START = "(?<![\\p{L}\\p{N}])";
const WORD_END = "(?![\\p{L}\\p{N}])";

// ---- folders and special files ---------------------------------------------------------------

/** The folders finished notes go to, in every language. */
const ARCHIVE_FOLDERS: readonly string[] = [...new Set(LANGUAGES.map((layout) => layout.archive))];
/** The folders projects are in, in every language. */
export const PROJECT_FOLDERS: readonly string[] = [...new Set(LANGUAGES.map((layout) => layout.projects))];

const isIn = (path: string, folders: readonly string[]) => folders.some((folder) => composed(path).startsWith(folder));
const isOne = (path: string, file: (layout: Layout) => string) => LANGUAGES.some((layout) => file(layout) === composed(path));

export const isContext = (path: string): boolean => path.toLowerCase() === CONTEXT_FILE;
export const isArchived = (path: string): boolean => isIn(path, ARCHIVE_FOLDERS);
export const inProjects = (path: string): boolean => isIn(path, PROJECT_FOLDERS);
/** A project's note: in a projects folder, and not one of its helper files ("_template.md"). */
export const isProject = (path: string): boolean => inProjects(path) && !path.split("/").pop()!.startsWith("_");
export const isTemplate = (path: string): boolean => isOne(path, (layout) => layout.projectTemplate);
export const isLessons = (path: string): boolean => isOne(path, (layout) => layout.lessons);
export const isJournal = (path: string): boolean => isIn(path, LANGUAGES.map((layout) => layout.journal));
export const isProposals = (path: string): boolean => isOne(path, (layout) => layout.proposals);

const withoutFolder = (path: string, folders: readonly string[]) => composed(path).slice(folders.find((folder) => isIn(path, [folder]))?.length ?? 0);
/** Where a project goes when it is archived, and back: its own folder under projects/ is kept under archive/. */
export const archivedPath = (path: string, lang: Lang): string => `${LAYOUTS[lang].archive}${withoutFolder(path, PROJECT_FOLDERS)}`;
export const restoredPath = (path: string, lang: Lang): string => `${LAYOUTS[lang].projects}${withoutFolder(path, ARCHIVE_FOLDERS)}`;

/** The language whose proposals file has this name, or English. */
export const langOfProposals = (file: string): Lang => MEMORY_LANGS.find((lang) => LAYOUTS[lang].proposals === file) ?? "en";

// ---- the memory's language and files ----------------------------------------------------------

/**
 * The language an existing memory is written in, from its file names; null when they don't tell.
 * Languages share a few names (diario/, journal/): the one with the most of its names wins, and
 * between those, the first of MEMORY_LANGS, except Italian against English, which stays unknown.
 */
export function memoryLangOf(paths: Iterable<string>): Lang | null {
  const list = [...paths].map(composed);
  const score = (layout: Layout) =>
    [
      list.includes(layout.proposals),
      list.includes(layout.lessons),
      list.some((p) => p.startsWith(layout.projects)),
      list.some((p) => p.startsWith(layout.journal)),
    ].filter(Boolean).length;
  const scores = MEMORY_LANGS.map((lang) => [lang, score(LAYOUTS[lang])] as const);
  const best = Math.max(...scores.map(([, n]) => n));
  if (best === 0) return null;
  const winners = scores.filter(([, n]) => n === best).map(([lang]) => lang);
  if (winners.includes("it") && winners.includes("en")) return null;
  return winners[0]!;
}

/** Where a memory keeps its special files and folders, and the language of what is written into it. */
export interface MemoryLayout extends Layout {
  lang: Lang;
}

/**
 * The layout of a memory, for assistants and for the web interface alike. The wizard stored its
 * language (and wrote its files in it); in a manual setup the files' names tell it, else English,
 * and the proposals file is the one that is there.
 */
export function layoutOf(stored: Lang | undefined, paths: readonly string[]): MemoryLayout {
  if (stored) return { ...LAYOUTS[stored], lang: stored };
  const lang = memoryLangOf(paths) ?? "en";
  const own = LAYOUTS[lang].proposals;
  return { ...LAYOUTS[lang], lang, proposals: paths.includes(own) ? own : (paths.find(isProposals) ?? own) };
}

// ---- section headings (their titles, without the "## ") -----------------------------------------
//
// All compared the same way: whatever the case and the accents ("Etat", "Proximos pasos"), and with
// anything after the title's own words ("Next steps:", "Status (December)").

const startsWith = (titles: string[]) => new RegExp(`^(?:${anyOf(titles.map(fold))})${WORD_END}`, "u");

const GLOBAL_RULES = startsWith(LANGUAGES.map((layout) => layout.headings.globalRules));
const PROJECT_RULES = startsWith(LANGUAGES.flatMap((layout) => [layout.headings.projectRules, layout.rulesWord]));
const RULES_WORD = anyOf(LANGUAGES.map((layout) => fold(layout.rulesWord)));
const RULES = new RegExp(`^(?:${RULES_WORD})${WORD_END}|(?:${RULES_WORD})(?:\\s*[(（].*|[^\\p{L}\\p{N}]*)$`, "u");
const STATUS = startsWith(LANGUAGES.map((layout) => layout.headings.status));
const NEXT_STEPS = startsWith(LANGUAGES.map((layout) => layout.headings.nextSteps));
const DECISIONS = startsWith(LANGUAGES.map((layout) => layout.headings.decisions));

/** The section new rules of a file go to: "Global rules" in context.md, "Project rules" or "Rules" elsewhere. */
export const isRulesSectionOf = (path: string, title: string): boolean => (isContext(path) ? GLOBAL_RULES : PROJECT_RULES).test(fold(title));
/** Any heading that introduces rules: "Global rules", "Regole del progetto", "Projektregeln"… */
export const isRulesHeading = (title: string): boolean => RULES.test(fold(title));
export const isStatusHeading = (title: string): boolean => STATUS.test(fold(title));
export const isNextStepsHeading = (title: string): boolean => NEXT_STEPS.test(fold(title));
export const isDecisionsHeading = (title: string): boolean => DECISIONS.test(fold(title));

// ---- labels ------------------------------------------------------------------------------------

/** Every language's proposal labels, and the other words assistants use for them, folded. */
const FIELDS: ReadonlyMap<string, Field> = new Map(
  LANGUAGES.flatMap((layout) => [
    ...Object.entries(layout.labels).map(([field, label]) => [fold(label), field as Field] as const),
    ...Object.entries(layout.aliases).map(([label, field]) => [fold(label), field] as const),
  ]),
);

/** The proposal field a label names ("Where", "dónde", "場所"), or undefined. */
export const fieldOf = (label: string): Field | undefined => FIELDS.get(fold(label).trim());

type ScopeField = Extract<Field, "when" | "why">;
const isScope = (field: Field | undefined): field is ScopeField => field === "when" || field === "why";
const SCOPE_WORDS = LANGUAGES.flatMap((layout) => [layout.labels.when, layout.labels.why, ...Object.keys(layout.aliases).filter((word) => isScope(layout.aliases[word]))]);
const SCOPE = new RegExp(`${WORD_START}(${anyOf(SCOPE_WORDS.flatMap((word) => [word, fold(word)]))})\\s*[:：]\\s*`, "giu");

/** The end of a rule line: when the rule applies, or why it exists. */
export interface Scope {
  field: ScopeField;
  value: string;
}

/** A rule line cut where its scope starts: "Use pnpm. When: always." → "Use pnpm.", and when. */
export function splitScope(line: string): { rule: string; scopes: Scope[] } {
  const text = line.normalize("NFC"); // macOS may write an accent apart from its letter
  const found = [...text.matchAll(SCOPE)];
  if (!found.length) return { rule: text, scopes: [] };
  const scopes = found.map((match, i) => ({
    field: fieldOf(match[1]!) as ScopeField,
    value: text
      .slice(match.index + match[0].length, found[i + 1]?.index ?? text.length)
      .trim()
      .replace(/[.;,。；，]$/, ""),
  }));
  return { rule: text.slice(0, found[0]!.index).trimEnd(), scopes: scopes.filter((scope) => scope.value) };
}

/** A rule line as the parts the owner edits apart. */
export function splitRule(text: string): { rule: string; when: string; why: string } {
  const { rule, scopes } = splitScope(text);
  const first = (field: ScopeField) => scopes.find((scope) => scope.field === field)?.value ?? "";
  return { rule: rule.trim(), when: first("when"), why: first("why") };
}

const PROBLEM = new RegExp(`^\\**(?:${anyOf(LANGUAGES.map((layout) => layout.problem))})\\**\\s*[:：]\\**\\s*`, "iu");

/** A lesson's first line without the "Problem:" it starts with, in any language. */
export const withoutProblemLabel = (line: string): string => line.replace(PROBLEM, "");
