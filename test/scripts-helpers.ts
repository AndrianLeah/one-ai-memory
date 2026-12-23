/**
 * A Shell for the commands of scripts/ that records what they do. git really runs, in a temporary repository
 * with settings of its own; any other program, and any git command that would leave this computer, must be
 * answered by the test. So no test can push, publish or deploy, whatever the command under test does.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Outcome, RunOptions, Shell } from "../scripts/shell.ts";

export const DONE: Outcome = { ok: true, out: "", err: "" };
export const FAILED: Outcome = { ok: false, out: "", err: "it failed, says the test" };

/** Answers a program instead of running it; undefined lets git run. */
export type Programs = (line: string, args: string[], options: RunOptions) => Outcome | undefined;

export class FakeShell implements Shell {
  italian = false;
  /** Every program run, as a command line. */
  calls: string[] = [];
  /** Everything shown. */
  shown: string[] = [];
  questions: string[] = [];
  /** The answers to come; with none left, there is no terminal to answer. */
  answers: string[] = [];
  /** The next program whose command line matches fails, once. */
  failing: RegExp | null = null;

  readonly root: string;
  private readonly programs: Programs;

  constructor(root: string, programs: Programs) {
    this.root = root;
    this.programs = programs;
  }

  run(command: string, args: string[], options: RunOptions = {}): Outcome {
    const line = [command, ...args].join(" ");
    this.calls.push(line);
    if (this.failing?.test(line)) {
      this.failing = null;
      return FAILED;
    }
    const answer = this.programs(line, args, options);
    if (answer) return answer;
    assert.equal(command, "git", `the test must answer: ${line}`);
    return git(this.root, args, options.env);
  }

  async ask(question: string): Promise<string> {
    this.questions.push(question);
    return this.answers.shift() ?? "";
  }

  log(text: string): void {
    this.shown.push(text);
  }

  /** What was shown since the last call, and the programs run: a new run of the command starts from nothing. */
  forget(): void {
    this.calls = [];
    this.shown = [];
    this.questions = [];
  }

  get text(): string {
    return this.shown.join("\n");
  }

  /** The programs run that match, in order. */
  ran(pattern: RegExp): string[] {
    return this.calls.filter((line) => pattern.test(line));
  }
}

/** git with none of this computer's settings (hooks, signing, identity), and no way to reach the network. */
export function git(cwd: string, args: string[], added: Record<string, string> = {}): Outcome {
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: "Test",
    GIT_AUTHOR_EMAIL: "test@example.com",
    GIT_COMMITTER_NAME: "Test",
    GIT_COMMITTER_EMAIL: "test@example.com",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: join(cwd, ".git", "no-global-config"),
    GIT_ALLOW_PROTOCOL: "file",
    GIT_TERMINAL_PROMPT: "0",
    // No housekeeping after a fetch or a commit: it takes longer than the command.
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: "maintenance.auto",
    GIT_CONFIG_VALUE_0: "false",
    ...added,
  };
  const { status, stdout, stderr } = spawnSync("git", args, { cwd, encoding: "utf8", env });
  return { ok: status === 0, out: stdout.trimEnd(), err: stderr.trimEnd() };
}

const newFolder = () => mkdtempSync(join(tmpdir(), "oam-scripts-"));

/** A repository in a temporary folder: a new one, on main, unless it is given. */
export class Repo {
  readonly dir: string;

  constructor(dir?: string) {
    this.dir = dir ?? newFolder();
    if (!dir) this.git("init", "--quiet", "--initial-branch=main", "--template=");
  }

  async copy(): Promise<Repo> {
    const dir = newFolder();
    await cp(this.dir, dir, { recursive: true });
    return new Repo(dir);
  }

  /** A git command that must work: its output. */
  git(...args: string[]): string {
    const { ok, out, err } = git(this.dir, args);
    assert.ok(ok, `git ${args.join(" ")}: ${err}`);
    return out;
  }

  write(path: string, text: string): void {
    mkdirSync(dirname(join(this.dir, path)), { recursive: true });
    writeFileSync(join(this.dir, path), text);
  }

  read(path: string): string {
    return readFileSync(join(this.dir, path), "utf8");
  }

  commit(message: string, files: Record<string, string> = {}): string {
    for (const [path, text] of Object.entries(files)) this.write(path, text);
    this.git("add", "--all");
    this.git("commit", "--quiet", "--allow-empty", "-m", message);
    return this.git("rev-parse", "HEAD");
  }

  /** The commits' subjects, newest first. */
  get log(): string[] {
    return this.git("log", "--format=%s").split("\n");
  }

  /** The files with changes not committed. */
  get dirty(): string {
    return this.git("status", "--porcelain");
  }

  remove(): void {
    rmSync(this.dir, { recursive: true, force: true });
  }
}
