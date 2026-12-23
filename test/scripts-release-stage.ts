/**
 * The stage for the tests of `npm run release`: a temporary repository ready to release, and GitHub: its git
 * side is a repository on this computer, its releases (gh) are played by the test. Importing it sets everything
 * up again before each test.
 */

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, before, beforeEach } from "node:test";
import { versionEntry, versionFileText } from "../scripts/changelog.ts";
import { main } from "../scripts/release.ts";
import { Stop } from "../scripts/shell.ts";
import { parseManifest } from "../src/update/manifest.ts";
import { DONE, FAILED, FakeShell, type Programs, Repo } from "./scripts-helpers.ts";

const json = (data: unknown) => `${JSON.stringify(data, null, 2)}\n`;
const WRANGLER = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8").replaceAll("\r\n", "\n");
export const CHANGELOG = `# Changelog

## Unreleased

### English

- A better search.

### Italiano

- Una ricerca migliore.

## 0.1.0 - 2026-01-01

### English

- First version.

### Italiano

- Prima versione.
`;

const FIRST = versionEntry({ version: "0.1.0", date: "2026-01-01", sha256: "0".repeat(64), security: false, manual: null, notes: { en: ["First version."], it: ["Prima versione."] } });

/** The maintainer's folder. */
export let repo: Repo;
/** The project's repository on GitHub. */
export let origin: Repo;
/** The release on GitHub: its text and its bundle, published unless it is a draft. */
export let online: { notes?: string; bundle?: Buffer; draft?: boolean };
export let shell: FakeShell;
/** The bundles the script has shown: the maintainer may look into them, so their folders stay. */
export let bundles: string[];
/** Each test has a temporary folder of its own: what the script leaves there goes with it. */
let temporary: string;
const TEMP_VARIABLES = ["TMPDIR", "TEMP", "TMP"] as const;
const systemTemp = TEMP_VARIABLES.map((name) => [name, process.env[name]] as const);
/** The script's folders in the temporary folder. */
export const leftFolders = () => readdirSync(temporary);

/** Runs the command, with this answer to its question; without one there is no terminal to answer. */
export async function release(answer?: "y" | "n", ...args: string[]): Promise<void> {
  shell.forget();
  shell.answers = answer ? [answer] : [];
  await main(["0.2.0", ...args], shell);
}
/** Runs a release that must stop with this message. */
export async function stops(expected: RegExp, run: () => Promise<void> = () => release("y")): Promise<void> {
  await assert.rejects(run, (error) => {
    assert.ok(error instanceof Stop, String(error));
    assert.match(error.message, expected);
    return true;
  });
}
/** Does something, once, right before the first program whose command line matches runs. */
export function rightBefore(program: RegExp, meanwhile: () => void): void {
  const run = shell.run.bind(shell);
  shell.run = (command, args, options) => {
    if (program.test([command, ...args].join(" "))) {
      shell.run = run;
      meanwhile();
    }
    return run(command, args, options);
  };
}
/** Answers the question after doing something, once. */
export function whileAsking(meanwhile: () => void): void {
  const ask = shell.ask.bind(shell);
  shell.ask = (question) => {
    shell.ask = ask;
    meanwhile();
    return ask(question);
  };
}

export const versionIn = (path: string) => (JSON.parse(repo.read(path)) as { version: string }).version;
/** The versions installations hear of, from GitHub's main. */
export const announced = () => parseManifest(JSON.parse(origin.git("show", "main:docs/version.json")));
export const onlineLog = () => origin.git("log", "--format=%s", "main").split("\n");
/** What must be the same before and after something that leaves no trace: every branch and tag, and the folder. */
export const state = () => ({ refs: repo.git("for-each-ref"), online: origin.git("for-each-ref"), dirty: repo.dirty, version: versionIn("package.json"), changelog: repo.read("CHANGELOG.md") });

/** Someone else commits to GitHub's main. */
export function someoneElsePushes(message: string, path: string): void {
  const theirs = new Repo();
  try {
    theirs.git("pull", "--quiet", origin.dir, "main");
    theirs.commit(message, { [path]: "export {};\n" });
    theirs.git("push", "--quiet", origin.dir, "main");
  } finally {
    theirs.remove();
  }
}

/** GitHub as the script sees it. */
const programs: Programs = (line, args) => {
  if (line === "git remote get-url origin") return { ...DONE, out: "https://github.com/AndrianLeah/one-ai-memory.git" };
  if (/^gh (--version|auth status)/.test(line)) return DONE;
  if (/^gh release view /.test(line)) {
    if (online.notes === undefined) return { ...FAILED, err: "release not found" };
    // Like the real one: only the fields asked for.
    const fields = { assets: online.bundle ? [{ name: "one-ai-memory-0.2.0.tar.gz" }] : [], isDraft: online.draft ?? false };
    const asked = args.at(-1)!.split(",") as Array<keyof typeof fields>;
    return { ...DONE, out: JSON.stringify(Object.fromEntries(asked.map((name) => [name, fields[name]]))) };
  }
  if (/^gh release (create|upload) /.test(line)) {
    if (args[1] === "create") {
      origin.git("rev-parse", "--verify", `refs/tags/${args[2]}`); // --verify-tag
      online.notes = readFileSync(args.at(-1)!, "utf8");
    }
    online.bundle = readFileSync(args[3]!);
    return DONE;
  }
  if (/^gh release edit v0\.2\.0 -R AndrianLeah\/one-ai-memory --draft=false$/.test(line)) {
    online.draft = false;
    return DONE;
  }
  if (/^gh release download /.test(line)) {
    const folder = args.at(-1)!;
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "one-ai-memory-0.2.0.tar.gz"), online.bundle!);
    return DONE;
  }
};

/** The repositories every test starts from, copied: quicker than making them each time. */
let template: Repo;
let templateOrigin: Repo;
before(() => {
  template = new Repo();
  template.commit("0.1.0", {
    "package.json": json({ name: "one-ai-memory", version: "0.1.0" }),
    "package-lock.json": json({ name: "one-ai-memory", version: "0.1.0", packages: { "": { version: "0.1.0" }, "node_modules/x": { version: "3.0.0" } } }),
    "server.json": json({ name: "io.github.AndrianLeah/one-ai-memory", version: "0.1.0" }),
    "CHANGELOG.md": CHANGELOG,
    "wrangler.jsonc": WRANGLER,
    "docs/version.json": versionFileText({ schema: 1, latest: "0.1.0", releases: [FIRST] }),
    "src/index.ts": "export {};\n",
  });
  template.git("tag", "v0.1.0");
  templateOrigin = new Repo();
  templateOrigin.git("config", "core.bare", "true");
  template.git("push", "--quiet", templateOrigin.dir, "main", "v0.1.0");
});
after(() => {
  template.remove();
  templateOrigin.remove();
});

/** The maintainer's folder becomes a new clone, as on another computer. */
export function cloneAgain(): void {
  repo.remove();
  origin.git("clone", "--quiet", origin.dir, repo.dir);
}

beforeEach(async () => {
  [repo, origin] = await Promise.all([template.copy(), templateOrigin.copy()]);
  repo.git("remote", "add", "origin", origin.dir);
  repo.git("fetch", "--quiet", "origin");
  online = {};
  bundles = [];
  temporary = mkdtempSync(join(tmpdir(), "oam-temp-"));
  for (const name of TEMP_VARIABLES) process.env[name] = temporary;

  shell = new FakeShell(repo.dir, programs);
  const log = shell.log.bind(shell);
  shell.log = (text) => {
    const path = /^Bundle {4}(.+)$/.exec(text)?.[1];
    if (path) bundles.push(path);
    log(text);
  };
});

afterEach(() => {
  repo.remove();
  origin.remove();
  for (const [name, value] of systemTemp) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  rmSync(temporary, { recursive: true, force: true });
});
