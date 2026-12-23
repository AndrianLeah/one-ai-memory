// `npm run check`: everything that must hold before a merge, its parts at the same time. They share no
// output: only the types rewrite worker-configuration.d.ts, only the build writes dist/. A part that
// passes takes one line; what a failed one printed comes whole, at the end.

import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Stop } from "./shell.ts";

/** npm scripts: `npm run <part>` runs one alone, with all it prints. */
export const PARTS = ["typecheck", "test", "build:dry-run"];

export interface PartResult {
  ok: boolean;
  output: string;
}

function runPart(part: string): Promise<PartResult> {
  const root = fileURLToPath(new URL("..", import.meta.url));
  return new Promise((resolve, reject) => {
    const child = spawn(`npm run ${part}`, { cwd: root, shell: true, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding("utf8").on("data", (text: string) => (output += text));
    child.on("error", reject);
    child.on("close", (code) => resolve({ ok: code === 0, output }));
  });
}

export async function main(_args: string[], run = runPart, log: (text: string) => void = console.log): Promise<void> {
  log(`Checking ${PARTS.join(", ")}…`);
  const started = performance.now();
  const results = await Promise.all(
    PARTS.map(async (part) => {
      const result = await run(part);
      log(`${result.ok ? "ok    " : "FAILED"}  ${part}  (${Math.round((performance.now() - started) / 1000)} s)`);
      return { part, ...result };
    }),
  );
  const failed = results.filter((result) => !result.ok);
  for (const { part, output } of failed) log(`\n──── npm run ${part} ────\n\n${output.trim()}`);
  if (failed.length) throw new Stop(`Failed: ${failed.map(({ part }) => part).join(", ")}.`);
}
