/** `npm run check` (scripts/check.ts): its parts run at the same time, and what failed is said last and whole. */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { main, type PartResult, PARTS } from "../scripts/check.ts";
import { Stop } from "../scripts/shell.ts";

describe("npm run check", () => {
  it("runs scripts that package.json has, all started before the first one ends", async () => {
    const { scripts } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { scripts: Record<string, string> };
    for (const part of PARTS) assert.ok(scripts[part], part);

    const waiting: Array<(result: PartResult) => void> = [];
    const shown: string[] = [];
    const run = main([], () => new Promise((resolve) => waiting.push(resolve)), (text) => shown.push(text));
    assert.equal(waiting.length, PARTS.length);
    for (const finish of waiting) finish({ ok: true, output: "lots of output" });
    await run;
    assert.equal(shown.length, 1 + PARTS.length);
    assert.doesNotMatch(shown.join("\n"), /lots of output/);
  });

  it("shows the whole output of what failed after every result, and fails", async () => {
    const shown: string[] = [];
    const run = async (part: string) => ({ ok: part !== "test", output: `output of ${part}\nto its end\n` });
    await assert.rejects(main([], run, (text) => shown.push(text)), (error) => error instanceof Stop && error.message === "Failed: test.");
    assert.match(shown.at(-1)!, /npm run test[^]*output of test\nto its end$/);
    assert.equal(shown.filter((text) => text.includes("output of")).length, 1);
  });

  it("really runs the npm scripts, in the project's folder", (t) => {
    const project = mkdtempSync(join(tmpdir(), "oam-check-"));
    t.after(() => rmSync(project, { recursive: true, force: true }));
    mkdirSync(join(project, "scripts"));
    for (const file of ["check.mjs", "check.ts", "start.mjs", "shell.ts"]) {
      copyFileSync(new URL(`../scripts/${file}`, import.meta.url), join(project, "scripts", file));
    }
    writeFileSync(join(project, "part.mjs"), 'console.log(`said by ${process.argv[2]}`);\nif (process.argv[2] === "typecheck") process.exit(3);\n');
    const scripts = Object.fromEntries(PARTS.map((part) => [part, `node part.mjs ${part}`]));
    writeFileSync(join(project, "package.json"), JSON.stringify({ type: "module", engines: { node: ">=22.18" }, scripts }));

    const { status, stdout, stderr } = spawnSync(process.execPath, [join(project, "scripts", "check.mjs")], { cwd: tmpdir(), encoding: "utf8" });
    assert.equal(status, 1);
    assert.match(stdout, /^ok +test /m);
    assert.match(stdout, /^FAILED +typecheck /m);
    assert.match(stdout, /^said by typecheck$/m);
    assert.doesNotMatch(stdout, /said by test/);
    assert.match(stderr, /Failed: typecheck\./);
  });
});

const WORKFLOW = new URL("../.github/workflows/check.yml", import.meta.url);

// One-click updates leave .github/ out: a copy of the project may not have it.
describe(".github/workflows/check.yml", { skip: !existsSync(WORKFLOW) && "no .github/ here" }, () => {
  it("runs npm run check on the oldest Node package.json allows, read-only and without secrets", () => {
    const workflow = readFileSync(WORKFLOW, "utf8").replaceAll("\r\n", "\n");
    const { engines } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { engines: { node: string } };
    assert.equal(/node-version: "([^"]+)"/.exec(workflow)?.[1], engines.node.replace(">=", ""));
    assert.match(workflow, /- run: npm run check\n/);
    assert.match(workflow, /^permissions:\n {2}contents: read\n\n/m);
    assert.doesNotMatch(workflow, /secrets\.|vars\.|: write/);
  });
});
