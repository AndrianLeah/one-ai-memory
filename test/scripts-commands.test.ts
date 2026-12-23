/**
 * The commands as they are typed (`node scripts/setup.mjs …`): each one starts from any folder, answers wrong
 * arguments with a message, and tells an older Node what it needs. All of them stop before running any program.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { searchWasm } from "../scripts/search-wasm.mjs";

const SCRIPTS = fileURLToPath(new URL("../scripts/", import.meta.url));
const elsewhere = mkdtempSync(join(tmpdir(), "oam-scripts-"));
after(() => rmSync(elsewhere, { recursive: true, force: true }));

/** Runs a file with node from another folder and with no terminal: its exit code and what it says. */
function node(args: string[]): { status: number | null; stdout: string; stderr: string } {
  const { status, stdout, stderr } = spawnSync(process.execPath, args, { cwd: elsewhere, encoding: "utf8", input: "" });
  return { status, stdout, stderr };
}

describe("the commands of scripts/", () => {
  it("answer wrong arguments with a message and exit code 1", () => {
    const cases: Array<[script: string, args: string[], message: RegExp]> = [
      ["release", [], /^\nUsage: npm run release/m],
      ["update", ["--latest"], /npm run update -- \[/],
      ["setup", ["not a name"], /GitHub/],
      ["setup", [], /GitHub/], // the question, with nobody to answer it
    ];
    for (const [script, args, message] of cases) {
      const { status, stderr } = node([join(SCRIPTS, `${script}.mjs`), ...args]);
      assert.equal(status, 1, script);
      assert.match(stderr, message, script);
      assert.doesNotMatch(stderr, /\n +at |unsettled top-level await/, script);
    }
  });

  it("tell an older Node which one is needed: the one package.json asks for", () => {
    const { engines } = JSON.parse(readFileSync(join(SCRIPTS, "..", "package.json"), "utf8")) as { engines: { node: string } };
    assert.match(engines.node, /^>=\d+\.\d+$/);
    const older = 'data:text/javascript,Object.defineProperty(process,"versions",{value:{...process.versions,node:"22.17.1"}})';
    for (const script of ["release", "update", "setup"]) {
      const { status, stderr } = node(["--import", older, join(SCRIPTS, `${script}.mjs`)]);
      assert.equal(status, 1, script);
      assert.match(stderr, new RegExp(`${engines.node.slice(2)}.*22\\.17\\.1`), script);
    }
  });

  it("write src/search.wasm also when the folder is reached through a link", () => {
    mkdirSync(join(elsewhere, "project", "scripts"), { recursive: true });
    mkdirSync(join(elsewhere, "project", "src"));
    copyFileSync(join(SCRIPTS, "search-wasm.mjs"), join(elsewhere, "project", "scripts", "search-wasm.mjs"));
    symlinkSync(join(elsewhere, "project"), join(elsewhere, "linked"), "junction");
    const { status, stdout } = node([join(elsewhere, "linked", "scripts", "search-wasm.mjs")]);
    assert.equal(status, 0);
    assert.match(stdout, /^Wrote .*search\.wasm \(307 bytes\)/);
    assert.deepEqual(new Uint8Array(readFileSync(join(elsewhere, "project", "src", "search.wasm"))), searchWasm());
  });
});
