// Starts a command of this folder. Plain JavaScript, like the .mjs files that call it: an older Node
// can still read it, and say what is needed, where a .ts file would only give a syntax error.

import { readFileSync } from "node:fs";

/** Whether Node `have` is older than `need` ("22.18"). @param {string} have @param {string} need */
function isOlder(have, need) {
  const [major = 0, minor = 0] = have.split(".").map(Number);
  const [needMajor = 0, needMinor = 0] = need.split(".").map(Number);
  return major < needMajor || (major === needMajor && minor < needMinor);
}

/**
 * Runs a command's main() with the arguments given in the terminal. A Stop is an answer, not a crash: its message, exit code 1.
 * @param {() => Promise<{ main: (args: string[]) => Promise<void> }>} load
 */
export async function start(load) {
  const { engines } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const need = engines.node.replace(">=", "");
  const have = process.versions.node;
  if (isOlder(have, need)) {
    const italian = Intl.DateTimeFormat().resolvedOptions().locale.startsWith("it");
    console.error(italian ? `Serve Node ${need} o più recente (hai ${have}).` : `Node ${need} or newer is needed (you have ${have}).`);
    process.exitCode = 1;
    return;
  }
  const [{ Stop }, { main }] = await Promise.all([import("./shell.ts"), load()]);
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    console.error(`\n${error.message}`);
    process.exitCode = 1;
  }
}
