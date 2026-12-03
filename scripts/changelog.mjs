// Release notes for scripts/release.mjs: reads them from CHANGELOG.md, files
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

import { bundleFileName, compareVersions, parseVersion } from "./bundle.mjs";

export const REPO = "AndrianLeah/one-ai-memory";
export const REPO_URL = `https://github.com/${REPO}`;
export const MAX_RELEASES = 20;

const LANGS = { English: "en", Italiano: "it" };
/** What the server accepts (src/version.ts). */
export const MAX_NOTES = 50;
export const MAX_NOTE = 1000;
export const MAX_MANUAL = 4000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-12-04" for a date, in local time. */
export function isoDate(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function sectionOf(lines, heading) {
  const start = lines.findIndex((line) => heading.test(line));
  if (start === -1) return null;
  let end = start + 1;
  while (end < lines.length && !/^## /.test(lines[end])) end++;
  return { start, end, match: heading.exec(lines[start]) };
}

const unreleasedHeading = /^## Unreleased\s*$/;
const versionHeading = (version) => new RegExp(`^## ${version.replaceAll(".", "\\.")} - (\\d{4}-\\d{2}-\\d{2})\\s*$`);

/** Parses the body of a version's section: { notes: { en, it }, security, manual }. */
export function parseNotes(bodyLines) {
  const notes = { en: [], it: [] };
  let security = false;
  let manual = null;
  let lang = null;
  let open = false; // whether an indented line continues the last bullet

  bodyLines.forEach((line, index) => {
    const where = `CHANGELOG.md, line ${index + 1} of the section`;
    if (/^\s*$/.test(line) || /^\s*<!--.*-->\s*$/.test(line)) {
      open = false;
      return;
    }
    const heading = /^### (.+?)\s*$/.exec(line);
    if (heading) {
      lang = LANGS[heading[1]];
      if (!lang) throw new Error(`${where}: unknown heading "${heading[1]}" (use "### English" and "### Italiano").`);
      open = false;
      return;
    }
    if (!lang) {
      const securityLine = /^Security:\s*(yes|no)\s*$/i.exec(line);
      if (securityLine) {
        security = securityLine[1].toLowerCase() === "yes";
        return;
      }
      const manualLine = /^Manual:\s*(.*)$/.exec(line);
      if (manualLine) {
        const parts = manualLine[1].split(/\s+\|\s+/).map((part) => part.trim());
        if (parts.length !== 2 || !parts[0] || !parts[1]) throw new Error(`${where}: write "Manual: <English text> | <Italian text>".`);
        manual = { en: parts[0], it: parts[1] };
        return;
      }
      throw new Error(`${where}: unexpected line "${line.trim()}" (before "### English" only "Security: yes" and "Manual: … | …" are allowed).`);
    }
    const bullet = /^[-*]\s+(.*\S)\s*$/.exec(line);
    if (bullet) {
      notes[lang].push(bullet[1].replace(/\s+/g, " "));
      open = true;
      return;
    }
    if (open && /^\s+\S/.test(line)) {
      const list = notes[lang];
      list[list.length - 1] += ` ${line.trim().replace(/\s+/g, " ")}`;
      return;
    }
    throw new Error(`${where}: notes are "- " bullets, found "${line.trim()}".`);
  });
  return { notes, security, manual };
}

/**
 * The notes of "## Unreleased" (version omitted) or of "## <version> - <date>",
 * from CHANGELOG.md's text: { notes, security, manual, date }.
 */
export function readNotes(changelog, version) {
  const lines = changelog.replace(/\r\n/g, "\n").split("\n");
  const section = sectionOf(lines, version ? versionHeading(version) : unreleasedHeading);
  if (!section) throw new Error(`CHANGELOG.md has no "## ${version ? `${version} - <date>` : "Unreleased"}" section.`);
  const parsed = parseNotes(lines.slice(section.start + 1, section.end));
  return { ...parsed, date: version ? section.match[1] : null };
}

/** Problems that keep notes from being released (empty list: fine) and warnings. */
export function checkNotes({ notes, manual = null }) {
  const problems = [];
  const warnings = [];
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
export function moveUnreleased(changelog, version, date) {
  const lines = changelog.replace(/\r\n/g, "\n").split("\n");
  if (sectionOf(lines, versionHeading(version))) throw new Error(`CHANGELOG.md already has a "## ${version}" section.`);
  const section = sectionOf(lines, unreleasedHeading);
  if (!section) throw new Error('CHANGELOG.md has no "## Unreleased" section.');
  const body = lines.slice(section.start + 1, section.end);
  while (body.length && !body[0].trim()) body.shift();
  while (body.length && !body.at(-1).trim()) body.pop();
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
  while (out.length && !out.at(-1).trim()) out.pop();
  return `${out.join("\n")}\n`;
}

/** The release's entry in docs/version.json. */
export function versionEntry({ version, date, sha256, notes, security, manual }) {
  return {
    version,
    date,
    url: `${REPO_URL}/releases/tag/v${version}`,
    bundle: `${REPO_URL}/releases/download/v${version}/${bundleFileName(version)}`,
    sha256,
    security,
    manual,
    notes: { en: [...notes.en], it: [...notes.it] },
  };
}

/** Problems with docs/version.json's content (empty list: fine): the same shape the server accepts. */
export function versionFileProblems(data) {
  const problems = [];
  const strings = (list) => Array.isArray(list) && list.length > 0 && list.every((item) => typeof item === "string" && item.trim() !== "");
  if (!data || typeof data !== "object" || Array.isArray(data)) return ["Not a JSON object."];
  if (data.schema !== 1) problems.push('"schema" must be 1.');
  if (!Array.isArray(data.releases)) return [...problems, '"releases" must be a list.'];
  if (data.releases.length > MAX_RELEASES) problems.push(`At most ${MAX_RELEASES} releases.`);
  const latest = data.releases[0]?.version ?? null;
  if (data.latest !== latest) problems.push(`"latest" must be ${JSON.stringify(latest)}, the first release's version.`);
  data.releases.forEach((release, index) => {
    const at = `releases[${index}]`;
    if (!release || typeof release !== "object") return problems.push(`${at} is not an object.`);
    const { version } = release;
    if (!parseVersion(version)) return problems.push(`${at}.version is not x.y.z.`);
    if (index > 0 && parseVersion(data.releases[index - 1]?.version) && compareVersions(data.releases[index - 1].version, version) <= 0) {
      problems.push(`${at}: releases must be newest first, without repeats.`);
    }
    if (typeof release.date !== "string" || !DATE.test(release.date)) problems.push(`${at}.date is not YYYY-MM-DD.`);
    if (release.url !== `${REPO_URL}/releases/tag/v${version}`) problems.push(`${at}.url is not the release's page.`);
    if (release.bundle !== `${REPO_URL}/releases/download/v${version}/${bundleFileName(version)}`) problems.push(`${at}.bundle is not the release's bundle.`);
    if (typeof release.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(release.sha256)) problems.push(`${at}.sha256 is not a lowercase hex sha256.`);
    if (typeof release.security !== "boolean") problems.push(`${at}.security is not true or false.`);
    const manual = release.manual;
    if (manual !== null && !(manual && typeof manual.en === "string" && manual.en.trim() && typeof manual.it === "string" && manual.it.trim())) {
      problems.push(`${at}.manual is neither null nor { "en": "…", "it": "…" }.`);
    }
    if (!release.notes || !strings(release.notes.en) || !strings(release.notes.it)) problems.push(`${at}.notes needs "en" and "it" lists of text.`);
  });
  return problems;
}

/** docs/version.json with a release added (or replaced): newest first, at most 20. */
export function addRelease(data, entry) {
  const problems = versionFileProblems(data);
  if (problems.length) throw new Error(`docs/version.json: ${problems.join(" ")}`);
  const releases = [entry, ...data.releases.filter((release) => release.version !== entry.version)]
    .sort((a, b) => compareVersions(b.version, a.version))
    .slice(0, MAX_RELEASES);
  return { schema: 1, latest: releases[0]?.version ?? null, releases };
}

/** The GitHub release's text: English, then Italian, then the bundle's checksum. */
export function releaseBody({ version, notes, security, manual, sha256 }) {
  const section = (title, list, { securityText, manualText, updateText }) => [
    `### ${title}`,
    "",
    ...(security ? [`**${securityText}**`, ""] : []),
    ...list.map((note) => `- ${note}`),
    "",
    manualText ?? updateText,
    "",
  ];
  return [
    ...section("English", notes.en, {
      securityText: "This release fixes a security issue: please update soon.",
      manualText: manual ? `**Manual steps needed:** ${manual.en}` : null,
      updateText: "Update from the web interface (Settings), or from a terminal with `npm run update`.",
    }),
    ...section("Italiano", notes.it, {
      securityText: "Questa versione corregge un problema di sicurezza: aggiorna appena puoi.",
      manualText: manual ? `**Servono passaggi manuali:** ${manual.it}` : null,
      updateText: "Aggiorna dall'interfaccia web (Impostazioni), oppure dal terminale con `npm run update`.",
    }),
    "---",
    "",
    `Update bundle \`${bundleFileName(version)}\`, sha256 \`${sha256}\``,
    "",
  ].join("\n");
}
