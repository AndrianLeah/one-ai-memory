// Release notes for scripts/release.ts: reads them from CHANGELOG.md, files
// them under the new version, and turns them into the entry that docs/version.json
// announces to every installation and into the GitHub release's text.
//
// CHANGELOG.md keeps the next release's notes under "## Unreleased":
//
//   ## Unreleased
//
//   Security: yes                          (optional: a security fix, shown prominently)
//   Manual: <English text> | <Italian text> (optional: needs manual steps, no one-click update)
//
//   ### English
//
//   - One short, user-facing sentence per change.
//
//   ### Italiano
//
//   - La stessa nota, in italiano.
//
// Notes are plain text (the interface shows them as they are): no Markdown. The
// server refuses the whole of docs/version.json if a note is longer than 1000
// characters, a language has more than 50 notes, or a Manual text is longer than
// 4000 characters: checkNotes stops a release before that.
//
// A Manual release turns one-click updates off for it and for every later version,
// until the owner is past it: the text must give everyone, Deploy-button copies
// included, a complete way to get the code (for example: follow "Update by hand"
// in the README).

import { compareVersions, isReleaseVersion, MAX_MANIFEST_BYTES, MAX_MANUAL, MAX_NOTE, MAX_NOTES, MAX_RELEASES } from "../src/release-format.ts";
import { splitLines } from "../src/text.ts";
import { parseManifest, type Release, type VersionManifest } from "../src/update/manifest.ts";
import { bundleFileName } from "./bundle.ts";
import { Stop } from "./shell.ts";

export const REPO = "AndrianLeah/one-ai-memory";
/** A release's page on GitHub. */
export const releaseUrl = (version: string): string => `https://github.com/${REPO}/releases/tag/v${version}`;
const bundleUrl = (version: string): string => `https://github.com/${REPO}/releases/download/v${version}/${bundleFileName(version)}`;

const LANGS: Record<string, "en" | "it"> = { English: "en", Italiano: "it" };

/** What a version's section of CHANGELOG.md says. */
export type ReleaseNotes = Pick<Release, "notes" | "security" | "manual">;

/** "2026-12-04" for a date, in local time. */
export function isoDate(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const isUnreleased = (line: string): boolean => /^## Unreleased\s*$/.test(line);

/** "## <version> - <date>", or null for any other line. */
function releaseHeading(line: string): Pick<Release, "version" | "date"> | null {
  const match = /^## (\S+) - (\d{4}-\d{2}-\d{2})\s*$/.exec(line);
  return match && { version: match[1]!, date: match[2]! };
}

/** Where the first section with such a heading starts (the heading itself) and ends (the next one). */
function sectionOf(lines: string[], isHeading: (line: string) => boolean): { start: number; end: number } | null {
  const start = lines.findIndex(isHeading);
  if (start === -1) return null;
  const next = lines.findIndex((line, index) => index > start && line.startsWith("## "));
  return { start, end: next === -1 ? lines.length : next };
}

const releaseSection = (lines: string[], version: string) => sectionOf(lines, (line) => releaseHeading(line)?.version === version);

function parseNotes(bodyLines: string[]): ReleaseNotes {
  const notes: Release["notes"] = { en: [], it: [] };
  let security = false;
  let manual: Release["manual"] = null;
  let lang: "en" | "it" | undefined;
  let open = false; // whether an indented line continues the last bullet

  bodyLines.forEach((line, index) => {
    const where = `CHANGELOG.md, line ${index + 1} of the section`;
    if (/^\s*$/.test(line) || /^\s*<!--.*-->\s*$/.test(line)) {
      open = false;
      return;
    }
    const heading = /^### (.+?)\s*$/.exec(line);
    if (heading) {
      lang = LANGS[heading[1]!];
      if (!lang) throw new Stop(`${where}: unknown heading "${heading[1]}" (use "### English" and "### Italiano").`);
      open = false;
      return;
    }
    if (!lang) {
      const securityLine = /^Security:\s*(yes|no)\s*$/i.exec(line);
      if (securityLine) {
        security = securityLine[1]!.toLowerCase() === "yes";
        return;
      }
      const manualLine = /^Manual:\s*(.*)$/.exec(line);
      if (manualLine) {
        const [en, it, ...rest] = manualLine[1]!.split(/\s+\|\s+/).map((part) => part.trim());
        if (!en || !it || rest.length) throw new Stop(`${where}: write "Manual: <English text> | <Italian text>".`);
        manual = { en, it };
        return;
      }
      throw new Stop(`${where}: unexpected line "${line.trim()}" (before "### English" only "Security: yes" and "Manual: … | …" are allowed).`);
    }
    const bullet = /^[-*]\s+(.*\S)\s*$/.exec(line);
    if (bullet) {
      notes[lang].push(bullet[1]!.replace(/\s+/g, " "));
      open = true;
      return;
    }
    if (open && /^\s+\S/.test(line)) {
      const list = notes[lang];
      list[list.length - 1] += ` ${line.trim().replace(/\s+/g, " ")}`;
      return;
    }
    throw new Stop(`${where}: notes are "- " bullets, found "${line.trim()}".`);
  });
  return { notes, security, manual };
}

/** The notes of "## Unreleased", from CHANGELOG.md's text. */
export function readUnreleased(changelog: string): ReleaseNotes {
  const lines = splitLines(changelog);
  const section = sectionOf(lines, isUnreleased);
  if (!section) throw new Stop('CHANGELOG.md has no "## Unreleased" section.');
  return parseNotes(lines.slice(section.start + 1, section.end));
}

/** The notes and the date of "## <version> - <date>", from CHANGELOG.md's text. */
export function readRelease(changelog: string, version: string): ReleaseNotes & Pick<Release, "date"> {
  const lines = splitLines(changelog);
  const section = releaseSection(lines, version);
  if (!section) throw new Stop(`CHANGELOG.md has no "## ${version} - <date>" section.`);
  return { ...parseNotes(lines.slice(section.start + 1, section.end)), date: releaseHeading(lines[section.start]!)!.date };
}

/** A step by hand, and the version that asks for it: null when it isn't released yet. */
interface ManualStep {
  version: string | null;
  manual: NonNullable<Release["manual"]>;
}

/** The steps by hand of the releases after `from`, up to `to`, and of what isn't released yet: oldest first, the order to do them in. */
export function manualSteps(changelog: string, from: string, to: string): ManualStep[] {
  const versions = splitLines(changelog)
    .flatMap((line) => releaseHeading(line)?.version ?? [])
    .filter((version) => compareVersions(version, from) > 0 && compareVersions(version, to) <= 0)
    .sort(compareVersions);
  return [...versions, null].flatMap((version) => {
    const { manual } = version ? readRelease(changelog, version) : readUnreleased(changelog);
    return manual ? [{ version, manual }] : [];
  });
}

/** Problems that keep notes from being released (empty list: fine) and warnings. */
export function checkNotes({ notes, manual = null }: { notes: Release["notes"]; manual?: Release["manual"] }): { problems: string[]; warnings: string[] } {
  const problems: string[] = [];
  const warnings: string[] = [];
  if (notes.en.length === 0) problems.push('No notes under "### English".');
  if (notes.it.length === 0) problems.push('No notes under "### Italiano".');
  for (const [lang, list] of Object.entries(notes)) {
    if (list.length > MAX_NOTES) problems.push(`${list.length} notes in ${lang === "en" ? "English" : "Italian"}: at most ${MAX_NOTES}.`);
    for (const note of list) {
      if (note.length > MAX_NOTE) problems.push(`A note of ${note.length} characters (at most ${MAX_NOTE}): "${note.slice(0, 60)}…"`);
    }
  }
  for (const text of manual ? [manual.en, manual.it] : []) {
    if (text.length > MAX_MANUAL) problems.push(`The Manual text is ${text.length} characters long (at most ${MAX_MANUAL}).`);
  }
  if (notes.en.length && notes.it.length && notes.en.length !== notes.it.length) {
    warnings.push(`${notes.en.length} English notes but ${notes.it.length} Italian ones: is a translation missing?`);
  }
  for (const note of [...notes.en, ...notes.it]) {
    if (/`|\]\(|\*\*/.test(note)) warnings.push(`Markdown shows as it is in the interface: "${note}"`);
  }
  return { problems, warnings };
}

/** Moves "## Unreleased"'s notes under "## <version> - <date>", leaving an empty "## Unreleased" above. */
export function moveUnreleased(changelog: string, version: string, date: string): string {
  const lines = splitLines(changelog);
  if (releaseSection(lines, version)) throw new Stop(`CHANGELOG.md already has a "## ${version}" section.`);
  const section = sectionOf(lines, isUnreleased);
  if (!section) throw new Stop('CHANGELOG.md has no "## Unreleased" section.');
  const body = lines.slice(section.start + 1, section.end);
  while (body.length && !body[0]!.trim()) body.shift();
  while (body.length && !body.at(-1)!.trim()) body.pop();
  const rest = lines.slice(section.end);
  const out = [
    ...lines.slice(0, section.start),
    "## Unreleased",
    "",
    "### English",
    "",
    "### Italiano",
    "",
    `## ${version} - ${date}`,
    "",
    ...body,
    ...(rest.length ? ["", ...rest] : []),
  ];
  while (out.length && !out.at(-1)!.trim()) out.pop();
  return `${out.join("\n")}\n`;
}

/** The release's entry in docs/version.json. */
export function versionEntry({ version, date, sha256, notes, security, manual }: Omit<Release, "url" | "bundle">): Release {
  return {
    version,
    date,
    url: releaseUrl(version),
    bundle: bundleUrl(version),
    sha256,
    security,
    manual,
    notes: { en: [...notes.en], it: [...notes.it] },
  };
}

/** docs/version.json's text, as it is committed and served. */
export const versionFileText = (data: unknown): string => `${JSON.stringify(data, null, 2)}\n`;
const versionFileSize = (data: unknown): number => Buffer.byteLength(versionFileText(data));

/**
 * Problems with docs/version.json's content (empty list: fine): what the server's own parser refuses (one refusal
 * and no installation sees any update), then what this project holds itself to and the server lets pass.
 */
export function versionFileProblems(data: unknown): string[] {
  try {
    parseManifest(data);
  } catch (error) {
    return [`Every installation would refuse it: ${(error as Error).message}.`];
  }
  const problems: string[] = [];
  const size = versionFileSize(data);
  if (size > MAX_MANIFEST_BYTES) problems.push(`Every installation would refuse it: ${size} bytes, over the ${MAX_MANIFEST_BYTES} bytes it reads.`);
  const { releases } = data as VersionManifest;
  for (const [index, { version, url, bundle, manual, notes }] of releases.entries()) {
    const at = `releases[${index}]`;
    if (!isReleaseVersion(version)) problems.push(`${at}.version is not x.y.z.`);
    if (index > 0 && compareVersions(releases[index - 1]!.version, version) <= 0) problems.push(`${at}: releases must be newest first.`);
    if (url !== releaseUrl(version)) problems.push(`${at}.url is not the release's page.`);
    if (bundle !== bundleUrl(version)) problems.push(`${at}.bundle is not the release's bundle.`);
    if (manual && !manual.it.trim()) problems.push(`${at}.manual has no Italian text.`);
    for (const lang of ["en", "it"] as const) {
      if (!notes[lang].length || notes[lang].some((note) => !note.trim())) problems.push(`${at}.notes.${lang} is empty, or has an empty note.`);
    }
  }
  return problems;
}

function checkedVersionFile(data: unknown): VersionManifest {
  const problems = versionFileProblems(data);
  if (problems.length) throw new Stop(`docs/version.json: ${problems.join(" ")}`);
  return data as VersionManifest;
}

/**
 * docs/version.json with a release added (or replaced), newest first. Past what installations accept, the oldest
 * go, but never one with steps by hand: a server older than it would jump over steps it no longer sees.
 */
export function addRelease(data: unknown, entry: Release): VersionManifest {
  const others = checkedVersionFile(data).releases.filter((release) => release.version !== entry.version);
  const releases = [entry, ...others].sort((a, b) => compareVersions(b.version, a.version));
  const file = () => ({ schema: 1, latest: releases[0]!.version, releases });
  while (releases.length > MAX_RELEASES || versionFileSize(file()) > MAX_MANIFEST_BYTES) {
    const oldest = releases.findLastIndex((release) => !release.manual);
    if (oldest < 1) throw new Stop(`docs/version.json holds at most ${MAX_RELEASES} releases and ${MAX_MANIFEST_BYTES} bytes, and the ones left need steps by hand: none can be dropped.`);
    releases.splice(oldest, 1);
  }
  return checkedVersionFile(file());
}

/** The GitHub release's text: English, then Italian, then the bundle's checksum. */
export function releaseBody({ version, notes, security, manual, sha256 }: ReleaseNotes & Pick<Release, "version" | "sha256">): string {
  const section = (title: string, list: string[], { securityText, manualText, updateText }: Record<"securityText" | "manualText" | "updateText", string>) => [
    `### ${title}`,
    "",
    ...(security ? [`**${securityText}**`, ""] : []),
    ...list.map((note) => `- ${note}`),
    "",
    manual ? manualText : updateText,
    "",
  ];
  return [
    ...section("English", notes.en, {
      securityText: "This release fixes a security issue: please update soon.",
      manualText: `**Manual steps needed:** ${manual?.en}`,
      updateText: "Update from the web interface (Settings), or from a terminal with `npm run update`.",
    }),
    ...section("Italiano", notes.it, {
      securityText: "Questa versione corregge un problema di sicurezza: aggiorna appena puoi.",
      manualText: `**Servono passaggi manuali:** ${manual?.it}`,
      updateText: "Aggiorna dall'interfaccia web (Impostazioni), oppure dal terminale con `npm run update`.",
    }),
    "---",
    "",
    `Update bundle \`${bundleFileName(version)}\`, sha256 \`${sha256}\``,
    "",
  ].join("\n");
}
