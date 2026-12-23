/**
 * The release notes (scripts/changelog.ts): CHANGELOG.md's format, the entry
 * docs/version.json announces, and the files of this repository themselves.
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  addRelease,
  checkNotes,
  manualSteps,
  moveUnreleased,
  readRelease,
  readUnreleased,
  releaseBody,
  versionEntry,
  versionFileProblems,
} from "../scripts/changelog.ts";
import { MAX_MANIFEST_BYTES, MAX_RELEASES } from "../src/release-format.ts";
import { parseManifest, type Release, type VersionManifest } from "../src/update/manifest.ts";
import { VERSION } from "../src/version.ts";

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
    const { notes, security, manual } = readUnreleased(CHANGELOG);
    assert.deepEqual(notes, { en: ["First note.", "Second note, on two lines."], it: ["Prima nota.", "Seconda nota, su due righe."] });
    assert.equal(security, true);
    assert.deepEqual(manual, { en: "Run the setup again.", it: "Ripeti l'installazione." });
    assert.deepEqual(checkNotes({ notes }), { problems: [], warnings: [] });
  });

  it("reads a released version's section, with CRLF line endings too", () => {
    const released = readRelease(CHANGELOG.replace(/\n/g, "\r\n"), "0.1.0");
    assert.deepEqual(released, { notes: { en: ["First version."], it: ["Prima versione."] }, security: false, manual: null, date: "2026-12-03" });
  });

  it("refuses what it doesn't understand, and empty notes", () => {
    assert.throws(() => readUnreleased("## Unreleased\n\n### Deutsch\n\n- Hallo.\n"), /unknown heading/);
    assert.throws(() => readUnreleased("## Unreleased\n\nSecurity: maybe\n"), /unexpected line/);
    assert.throws(() => readUnreleased("## Unreleased\n\nManual: only English\n"), /Manual:/);
    assert.throws(() => readUnreleased("## Unreleased\n\n### English\n\nNot a bullet.\n"), /bullets/);
    assert.throws(() => readUnreleased("# Changelog\n"), /no "## Unreleased"/);
    const empty = readUnreleased("## Unreleased\n\n### English\n\n### Italiano\n");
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
    assert.deepEqual(readRelease(moved, "0.2.0"), { ...readUnreleased(CHANGELOG), date: "2026-12-04" });
    assert.deepEqual(readUnreleased(moved).notes, { en: [], it: [] });
    assert.deepEqual(readRelease(moved, "0.1.0").notes.en, ["First version."]);
    assert.throws(() => moveUnreleased(moved, "0.2.0", "2026-12-05"), /already has/);
  });

  it("keeps this repository's CHANGELOG.md readable by the release script", () => {
    const changelog = readFileSync(new URL("CHANGELOG.md", ROOT), "utf8");
    const unreleased = readUnreleased(changelog);
    assert.equal(unreleased.notes.en.length, unreleased.notes.it.length);
    assert.deepEqual(checkNotes(unreleased).problems.filter((p) => !/^No notes/.test(p)), []);
    // npm run update reads every release on its way.
    assert.doesNotThrow(() => manualSteps(changelog, "0.0.0", VERSION));
  });
});

describe("steps by hand on the way to a version", () => {
  it("lists them oldest first, from the one after the version in use, then those not released yet", () => {
    const section = (version: string, manual = "") => `## ${version} - 2026-01-01\n\n${manual}\n\n### English\n\n- N.\n`;
    const releases = [
      section("0.10.0", "Manual: C. | C it."),
      section("0.9.0"),
      section("0.2.0", "Manual: B. | B it."),
      section("0.1.0", "Manual: A. | A it."),
    ].join("\n");
    const steps = (from: string, to: string, unreleased = "") =>
      manualSteps(`## Unreleased\n\n${unreleased}\n\n${releases}`, from, to).map(({ version, manual }) => `${version} ${manual.en}`);
    assert.deepEqual(steps("0.1.0", "0.10.0"), ["0.2.0 B.", "0.10.0 C."]);
    assert.deepEqual(steps("0.9.0", "0.10.0", "Manual: D. | D it."), ["0.10.0 C.", "null D."]);
    assert.deepEqual(steps("0.0.1", "0.9.0"), ["0.1.0 A.", "0.2.0 B."]);
    assert.deepEqual(steps("0.10.0", "0.10.0"), []);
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
    let data: VersionManifest = { schema: 1, latest: null, releases: [] };
    for (let patch = 1; patch <= 22; patch++) data = addRelease(data, entryFor(`0.1.${patch}`));
    data = addRelease(data, entryFor("0.0.9")); // older than all: falls off the end
    assert.equal(data.releases.length, MAX_RELEASES);
    assert.equal(data.latest, "0.1.22");
    assert.equal(data.releases.at(-1)!.version, "0.1.3");
    const again = addRelease(data, { ...entryFor("0.1.22"), security: true });
    assert.equal(again.releases.length, MAX_RELEASES);
    assert.equal(again.releases[0]!.security, true);
    assert.deepEqual(versionFileProblems(again), []);
  });

  it("never drops a release with manual steps: installations older than it would jump over them", () => {
    const manual = { en: "Do X.", it: "Fai X." };
    let data: VersionManifest = { schema: 1, latest: null, releases: [] };
    const add = (version: string, steps: typeof manual | null) => {
      data = addRelease(data, { ...entryFor(version), manual: steps });
    };
    add("0.1.0", manual);
    for (let minor = 2; minor <= 40; minor++) add(`0.${minor}.0`, null);
    assert.equal(data.releases.length, MAX_RELEASES);
    assert.deepEqual([data.latest, data.releases.at(-2)!.version, data.releases.at(-1)!.version], ["0.40.0", "0.22.0", "0.1.0"]);
    assert.deepEqual(data.releases.at(-1)!.manual, manual);
    assert.deepEqual(parseManifest(data), data, "installations accept the gap");

    // Nothing left to drop: better no release than one that hides steps or itself.
    for (let minor = 41; minor < 60; minor++) add(`0.${minor}.0`, manual);
    assert.throws(() => add("0.60.0", null), /steps by hand/);
  });

  it("spots a file the server would refuse", () => {
    const entry = entryFor("0.2.0");
    assert.ok(versionFileProblems({ schema: 1, latest: null, releases: [entry] }).length > 0);
    assert.ok(versionFileProblems({ schema: 1, latest: "0.2.0", releases: [{ ...entry, bundle: "https://example.com/x.tar.gz" }] }).length > 0);
    assert.ok(versionFileProblems({ schema: 1, latest: "0.2.0", releases: [{ ...entry, sha256: "ABC" }] }).length > 0);
    assert.ok(versionFileProblems({ schema: 1, latest: "0.2.0", releases: [entryFor("0.1.0"), entry] }).length > 0);
    assert.throws(() => addRelease({ schema: 2, latest: null, releases: [] }, entry), /schema/);
  });

  it("stays under the size installations read: the oldest releases go", () => {
    const long = Array.from({ length: 50 }, () => "n".repeat(1000));
    const big = (version: string): Release => ({ ...entryFor(version), notes: { en: long, it: long } });
    const data = { schema: 1 as const, latest: "0.2.0", releases: [big("0.2.0"), big("0.1.0")] };
    assert.deepEqual(versionFileProblems(data), []);
    const three = { ...data, latest: "0.3.0", releases: [big("0.3.0"), ...data.releases] };
    assert.match(versionFileProblems(three).join(" "), new RegExp(`${MAX_MANIFEST_BYTES} bytes`));
    assert.deepEqual(addRelease(data, big("0.3.0")).releases.map((release) => release.version), ["0.3.0", "0.2.0"]);
  });

  it("keeps this repository's docs/version.json valid, for the release script and for the server", () => {
    const data = JSON.parse(readFileSync(new URL("docs/version.json", ROOT), "utf8"));
    assert.deepEqual(versionFileProblems(data), []);
    assert.doesNotThrow(() => parseManifest(data));
  });
});

describe("the checks on GitHub", () => {
  const workflow = new URL(".github/workflows/check.yml", ROOT);
  // Some of the tests expect the files as this repository ships them, which a copy of the project changes.
  it("run only in this repository, not in a copy of it", { skip: !existsSync(workflow) && "no workflow here" }, () => {
    assert.match(readFileSync(workflow, "utf8"), /^ {4}if: github\.repository == 'AndrianLeah\/one-ai-memory'\r?$/m);
  });
});

describe("the files a release bumps", () => {
  it("are at one version, and written the way the release script writes them back", () => {
    const { version } = JSON.parse(readFileSync(new URL("package.json", ROOT), "utf8")) as { version: string };
    // server.json is what the MCP Registry reads.
    for (const path of ["package.json", "package-lock.json", "server.json"]) {
      const text = readFileSync(new URL(path, ROOT), "utf8").replaceAll("\r\n", "\n");
      const data = JSON.parse(text) as { version: string };
      assert.equal(data.version, version, path);
      assert.equal(`${JSON.stringify(data, null, 2)}\n`, text, path);
    }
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
