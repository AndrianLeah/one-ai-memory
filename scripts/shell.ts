// What the commands of this folder use to act on the world: programs, questions and messages go
// through a Shell, so the tests run the same commands with a recording one, in a temporary folder.

import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

export interface Outcome {
  ok: boolean;
  out: string;
  err: string;
}

export interface RunOptions {
  /** Added to this process's environment. */
  env?: Record<string, string>;
  /** "inherit": the program shows its own output and may ask questions. Left out: its output is only in the outcome. */
  stdio?: "inherit" | "ignore";
}

export interface Shell {
  /** The project's folder: every program runs there, wherever the command was typed. */
  root: string;
  /** Runs a program to its end. One that isn't installed fails like one that ends with an error. */
  run(command: string, args: string[], options?: RunOptions): Outcome;
  /** The answer to a question; empty when there is no terminal to answer. */
  ask(question: string): Promise<string>;
  log(text: string): void;
  italian: boolean;
}

/** Why a command ends without doing what was asked: shown as it is, with exit code 1. */
export class Stop extends Error {
  override name = "Stop";
}

function run(root: string, command: string, args: string[], { env, stdio }: RunOptions = {}): Outcome {
  // npm and npx are .cmd files on Windows: they run through cmd.exe (the commands check their arguments before).
  const throughCmd = process.platform === "win32" && (command === "npm" || command === "npx");
  const [file, list] = throughCmd ? [process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", command, ...args]] : [command, args];
  const result = spawnSync(file, list, { cwd: root, encoding: "utf8", maxBuffer: 1 << 30, windowsHide: true, stdio, env: { ...process.env, ...env } });
  return { ok: result.status === 0, out: (result.stdout ?? "").trimEnd(), err: result.error?.message ?? (result.stderr ?? "").trimEnd() };
}

async function ask(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await new Promise((resolve) => {
      rl.once("close", () => resolve(""));
      rl.question(question).then(resolve, () => resolve(""));
    });
  } finally {
    rl.close();
  }
}

/** This computer: the project's own folder, real programs, the terminal. */
export function localShell(): Shell {
  const root = fileURLToPath(new URL("..", import.meta.url));
  return {
    root,
    run: (command, args, options) => run(root, command, args, options),
    ask,
    log: (text) => console.log(text),
    italian: Intl.DateTimeFormat().resolvedOptions().locale.startsWith("it"),
  };
}

/** A program's output; when it fails, the command stops with the program's own words. */
export function runOrThrow(shell: Shell, command: string, args: string[], options?: RunOptions): string {
  const { ok, out, err } = shell.run(command, args, options);
  if (!ok) throw new Stop(`${command} ${args.join(" ")} failed${err ? `:\n${err}` : "."}`);
  return out;
}

/** The files git knows whose changes aren't committed. */
export const changedFiles = (shell: Shell): string[] => runOrThrow(shell, "git", ["diff", "HEAD", "--name-only"]).split("\n").filter(Boolean);

/** Whether a commit is in the history of another (a commit is in its own). */
export const isAncestor = (shell: Shell, commit: string, of: string): boolean => shell.run("git", ["merge-base", "--is-ancestor", commit, of]).ok;

/** The commands for owners speak Italian or English, like the computer they run on. */
export const translator =
  (shell: Shell) =>
  (it: string, en: string): string =>
    shell.italian ? it : en;

export const confirm = async (shell: Shell, question: string): Promise<boolean> => /^(y|yes|s|si|sì)$/i.test((await shell.ask(question)).trim());

/** A GitHub username as typed ("@name" too), or null when it can't be one: it ends up in a command line. */
export function parseLogin(typed: string): string | null {
  const login = typed.trim().replace(/^@/, "");
  return /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(login) ? login : null;
}
