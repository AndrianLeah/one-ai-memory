/**
 * The stage for the tests of `npm run update`: the project on GitHub and a terminal install of its first
 * version, in temporary folders. npm is played by the test: nothing is installed or deployed. Importing it
 * sets everything up again before each test.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, afterEach, before, beforeEach } from "node:test";
import { pathToFileURL } from "node:url";
import { Stop } from "../scripts/shell.ts";
import { main } from "../scripts/update.ts";
import { DONE, FakeShell, type Programs, Repo } from "./scripts-helpers.ts";

export const WRANGLER = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8").replaceAll("\r\n", "\n");

/** A release's package.json and CHANGELOG.md: each version with its "Manual:" text, if any, newest first. */
export function files(...versions: Array<[version: string, manual?: string]>): Record<string, string> {
  const section = ([version, manual]: [string, string?]) =>
    `## ${version} - 2026-01-01\n\n${manual ? `Manual: ${manual}\n\n` : ""}### English\n\n- Notes of ${version}.\n\n### Italiano\n\n- Note della ${version}.\n`;
  return {
    "package.json": `${JSON.stringify({ name: "one-ai-memory", version: versions[0]![0] }, null, 2)}\n`,
    "CHANGELOG.md": ["# Changelog\n", "## Unreleased\n", ...versions.map(section)].join("\n"),
  };
}

/** The project on GitHub: 0.1.0, 0.2.0, 0.10.0 and one commit after it. */
export let project: Repo;
/** A terminal install of 0.1.0, which has never run `npm run update`. */
export let clone: Repo;
export let shell: FakeShell;
let template: Repo;

before(() => {
  project = new Repo();
  project.commit("0.1.0", { ...files(["0.1.0"]), "wrangler.jsonc": WRANGLER, "package-lock.json": "{}\n" });
  project.git("tag", "v0.1.0");
  template = new Repo();
  template.git("remote", "add", "origin", project.dir);
  template.git("pull", "--quiet", "origin", "main");
  template.git("branch", "--quiet", "--set-upstream-to=origin/main");

  project.commit("0.2.0", files(["0.2.0"], ["0.1.0"]));
  project.git("tag", "v0.2.0");
  project.commit("0.10.0", files(["0.10.0"], ["0.2.0"], ["0.1.0"]));
  project.git("tag", "v0.10.0");
  project.commit("Work after the release", { "src/new.ts": "export {};\n" });
  project.git("tag", "v0.11.0-beta");
});
after(() => {
  project.remove();
  template.remove();
});

const npmWorks: Programs = (line) => (line.startsWith("npm ") ? DONE : undefined);
/** From here on these programs answer; npm still works unless they say otherwise. */
export function answerWith(programs: Programs): void {
  shell = new FakeShell(clone.dir, (...run) => programs(...run) ?? npmWorks(...run));
}
beforeEach(async () => {
  clone = await template.copy();
  answerWith(npmWorks);
});
afterEach(() => clone.remove());

/** The install becomes a new clone of the project, made with these options. */
export function cloneAgain(...options: string[]): void {
  clone.remove();
  project.git("clone", "--quiet", ...options, pathToFileURL(project.dir).href, clone.dir);
}

/** For the tests of a suite, the newest release is 0.13.0, after a 0.12.0, and there are steps by hand on the way to them. */
export function releasesWithSteps(): void {
  const before: Parameters<typeof files> = [["0.12.0", "Set the new secret. | Imposta il nuovo segreto."], ["0.11.0", "Run the setup again. | Ripeti l'installazione."], ["0.10.0"], ["0.1.0", "Old steps. | Vecchi passaggi."]];
  beforeEach(() => {
    project.git("checkout", "--quiet", "-B", "manual", "v0.10.0");
    project.commit("0.12.0", files(...before));
    project.git("tag", "v0.12.0");
    project.commit("0.13.0", files(["0.13.0"], ...before));
    project.git("tag", "v0.13.0");
  });
  afterEach(() => {
    project.git("tag", "-d", "v0.12.0", "v0.13.0");
    project.git("checkout", "--quiet", "main");
  });
}

export const update = async (...args: string[]) => {
  shell.forget();
  await main(args, shell);
};
/** Runs an update that must stop with this message. */
export const fails = async (expected: RegExp, ...args: string[]): Promise<string> => {
  shell.forget();
  let message = "";
  await assert.rejects(main(args, shell), (error) => {
    assert.ok(error instanceof Stop, String(error));
    assert.match(error.message, expected);
    message = error.message;
    return true;
  });
  return message;
};
export const npm = () => shell.ran(/^npm /);
export const DEPLOY = "npm run deploy -- --var INSTALL_SOURCE:terminal";
