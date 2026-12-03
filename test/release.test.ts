/**
 * The release notes (scripts/changelog.mjs): CHANGELOG.md's format, the entry
 * docs/version.json announces, and the files of this repository themselves.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  addRelease,
  checkNotes,
  MAX_RELEASES,
  moveUnreleased,
  readNotes,
  releaseBody,
  versionEntry,
  versionFileProblems,
} from "../scripts/changelog.mjs";
import { parseManifest } from "../src/version.ts";

const ROOT = new URL("..", import.meta.url);
const SHA = "ab".repeat(32);

const CHANGELOG = `# Changelog

Intro.

## Unreleased

Security: yes
Manual: Run the setup again. | Ripeti l'installazione.

### English

- First note.
- Second note,
  on two lines.

### Italiano

- Prima nota.
* Seconda nota,
  su due righe.

## 0.1.0 - 2026-12-03

### English

- First version.

### Italiano

- Prima versione.
`;

const entryFor = (version: string) =>
  versionEntry({ version, date: "2026-12-04", sha256: SHA, notes: { en: ["Note."], it: ["Nota."] }, security: false, manual: null });

describe("CHANGELOG.md notes", () => {
  it("reads the Unreleased section: bullets, continuation lines, security and manual steps", () => {
    const { notes, security, manual, date } = readNotes(CHANGELOG);
    assert.deepEqual(notes, { en: ["First note.", "Second note, on two lines."], it: ["Prima nota.", "Seconda nota, su due righe."] });
    assert.equal(security, true);
    assert.deepEqual(manual, { en: "Run the setup again.", it: "Ripeti l'installazione." });
    assert.equal(date, null);
    assert.deepEqual(checkNotes({ notes }), { problems: [], warnings: [] });
  });

  it("reads a released version's section, with CRLF line endings too", () => {
    const released = readNotes(CHANGELOG.replace(/\n/g, "\r\n"), "0.1.0");
    assert.deepEqual(released, { notes: { en: ["First version."], it: ["Prima versione."] }, security: false, manual: null, date: "2026-12-03" });
  });

  it("refuses what it doesn't understand, and empty notes", () => {
    assert.throws(() => readNotes("## Unreleased\n\n### Deutsch\n\n- Hallo.\n"), /unknown heading/);
    assert.throws(() => readNotes("## Unreleased\n\nSecurity: maybe\n"), /unexpected line/);
    assert.throws(() => readNotes("## Unreleased\n\nManual: only English\n"), /Manual:/);
    assert.throws(() => readNotes("## Unreleased\n\n### English\n\nNot a bullet.\n"), /bullets/);
    assert.throws(() => readNotes("# Changelog\n"), /no "## Unreleased"/);
    const empty = readNotes("## Unreleased\n\n### English\n\n### Italiano\n");
    assert.equal(checkNotes(empty).problems.length, 2);
    assert.equal(checkNotes({ notes: { en: ["A.", "B."], it: ["`A`."] } }).warnings.length, 2);
  });

  it("stops notes the server would refuse: too long, too many, or a manual text too long", () => {
    const long = "x".repeat(1001);
    assert.match(checkNotes({ notes: { en: [long], it: ["Nota."] } }).problems.join(" "), /1001 characters/);
    assert.equal(checkNotes({ notes: { en: ["x".repeat(1000)], it: ["Nota."] } }).problems.length, 0);
    assert.match(checkNotes({ notes: { en: Array(51).fill("A."), it: ["B."] } }).problems.join(" "), /at most 50/);
    assert.match(checkNotes({ notes: { en: ["A."], it: ["B."] }, manual: { en: "y".repeat(4001), it: "Fai X." } }).problems.join(" "), /Manual/);
    // What the server would say about the same notes.
    const entry = versionEntry({ version: "0.2.0", date: "2026-12-04", sha256: SHA, notes: { en: [long], it: ["Nota."] }, security: false, manual: null });
    assert.throws(() => parseManifest({ schema: 1, latest: "0.2.0", releases: [entry] }), /at most 1000/);
  });

  it("moves the notes under the new version and leaves an empty Unreleased section", () => {
    const moved = moveUnreleased(CHANGELOG, "0.2.0", "2026-12-04");
    assert.ok(moved.startsWith("# Changelog\n\nIntro.\n\n## Unreleased\n\n### English\n\n### Italiano\n\n## 0.2.0 - 2026-12-04\n\nSecurity: yes\n"));
    assert.ok(moved.endsWith("- Prima versione.\n"));
    assert.deepEqual(readNotes(moved, "0.2.0"), { ...readNotes(CHANGELOG), date: "2026-12-04" });
    assert.deepEqual(readNotes(moved).notes, { en: [], it: [] });
    assert.deepEqual(readNotes(moved, "0.1.0").notes.en, ["First version."]);
    assert.throws(() => moveUnreleased(moved, "0.2.0", "2026-12-05"), /already has/);
  });

  it("keeps this repository's CHANGELOG.md readable by the release script", () => {
    const changelog = readFileSync(new URL("CHANGELOG.md", ROOT), "utf8");
    const unreleased = readNotes(changelog);
    assert.equal(unreleased.notes.en.length, unreleased.notes.it.length);
    assert.deepEqual(checkNotes(unreleased).problems.filter((p) => !/^No notes/.test(p)), []);
  });
});

describe("docs/version.json", () => {
  it("announces a release with the addresses the server accepts", () => {
    const entry = entryFor("0.2.0");
    assert.equal(entry.url, "https://github.com/AndrianLeah/one-ai-memory/releases/tag/v0.2.0");
    assert.equal(entry.bundle, "https://github.com/AndrianLeah/one-ai-memory/releases/download/v0.2.0/one-ai-memory-0.2.0.tar.gz");
    assert.deepEqual(Object.keys(entry), ["version", "date", "url", "bundle", "sha256", "security", "manual", "notes"]);
    assert.deepEqual(versionFileProblems({ schema: 1, latest: "0.2.0", releases: [entry] }), []);
  });

  it("keeps releases newest first, replaces a repeat and keeps at most 20", () => {
    let data = { schema: 1, latest: null, releases: [] as unknown[] };
    for (let patch = 1; patch <= 22; patch++) data = addRelease(data, entryFor(`0.1.${patch}`));
    data = addRelease(data, entryFor("0.0.9")); // older than all: falls off the end
    assert.equal(data.releases.length, MAX_RELEASES);
    assert.equal(data.latest, "0.1.22");
    assert.equal((data.releases.at(-1) as { version: string }).version, "0.1.3");
    const again = addRelease(data, { ...entryFor("0.1.22"), security: true });
    assert.equal(again.releases.length, MAX_RELEASES);
    assert.equal((again.releases[0] as { security: boolean }).security, true);
    assert.deepEqual(versionFileProblems(again), []);
  });

  it("spots a file the server would refuse", () => {
    const entry = entryFor("0.2.0");
    assert.ok(versionFileProblems({ schema: 1, latest: null, releases: [entry] }).length > 0);
    assert.ok(versionFileProblems({ schema: 1, latest: "0.2.0", releases: [{ ...entry, bundle: "https://example.com/x.tar.gz" }] }).length > 0);
    assert.ok(versionFileProblems({ schema: 1, latest: "0.2.0", releases: [{ ...entry, sha256: "ABC" }] }).length > 0);
    assert.ok(versionFileProblems({ schema: 1, latest: "0.2.0", releases: [entryFor("0.1.0"), entry] }).length > 0);
    assert.throws(() => addRelease({ schema: 2, latest: null, releases: [] }, entry), /schema/);
  });

  it("keeps this repository's docs/version.json valid, for the release script and for the server", () => {
    const data = JSON.parse(readFileSync(new URL("docs/version.json", ROOT), "utf8"));
    assert.deepEqual(versionFileProblems(data), []);
    assert.doesNotThrow(() => parseManifest(data));
  });
});

describe("GitHub release text", () => {
  it("has the English notes, then the Italian ones, then the bundle's checksum", () => {
    const body = releaseBody({ version: "0.2.0", notes: { en: ["Note."], it: ["Nota."] }, security: true, manual: null, sha256: SHA });
    const order = ["### English", "- Note.", "### Italiano", "- Nota.", SHA].map((text) => body.indexOf(text));
    assert.ok(order.every((index, i) => index >= 0 && (i === 0 || index > order[i - 1]!)), body);
    assert.match(body, /security issue/);
    assert.match(releaseBody({ version: "0.2.0", notes: { en: ["N."], it: ["N."] }, security: false, manual: { en: "Do X.", it: "Fai X." }, sha256: SHA }), /Manual steps needed:\*\* Do X\./);
  });
});
