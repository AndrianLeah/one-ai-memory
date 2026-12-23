/**
 * `npm run setup` (scripts/setup.ts) in a temporary clone: what it runs, what it leaves in the folder, and how
 * it stops. Wrangler, Vite and the browser are played by the test: nothing is deployed.
 */

import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { afterEach, beforeEach, describe, it } from "node:test";
import { main as setup } from "../scripts/setup.ts";
import { Stop } from "../scripts/shell.ts";
import { main as update } from "../scripts/update.ts";
import { DONE, FAILED, FakeShell, Repo } from "./scripts-helpers.ts";

const WRANGLER = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8").replaceAll("\r\n", "\n");
const PROVISIONED = WRANGLER.replace('{ "binding": "OAUTH_KV" }', '{ "binding": "OAUTH_KV", "id": "0123456789abcdef0123456789abcdef" }');
const WHOAMI = "npx wrangler whoami --json";
const deploy = (login: string) => `npx wrangler deploy --var OWNER_GITHUB_LOGIN:${login} --var INSTALL_SOURCE:terminal`;

let repo: Repo;
let shell: FakeShell;
let signedIn: boolean;
let targets: string[];

beforeEach(() => {
  repo = new Repo();
  repo.commit("0.1.0", { "wrangler.jsonc": WRANGLER, "package.json": '{ "version": "0.1.0" }\n', "CHANGELOG.md": "# Changelog\n\n## Unreleased\n" });
  signedIn = true;
  targets = ["https://memory.example.com", "https://one-ai-memory.me.workers.dev", "schedule: * * * * *"];
  shell = new FakeShell(repo.dir, (line, _args, options) => {
    if (line === WHOAMI) return signedIn ? DONE : FAILED;
    if (line.startsWith("npx wrangler deploy")) {
      repo.write("wrangler.jsonc", PROVISIONED);
      writeFileSync(options.env!.WRANGLER_OUTPUT_FILE_PATH!, `{"type":"wrangler-session"}\n${JSON.stringify({ type: "deploy", targets })}\n`);
    }
    return line.startsWith("git ") ? undefined : DONE;
  });
});
afterEach(() => repo.remove());

const stops = (expected: RegExp, ...args: string[]) => assert.rejects(setup(args, shell), (error) => error instanceof Stop && expected.test(error.message));
const programs = () => shell.calls.filter((line) => !line.startsWith("git "));

describe("npm run setup", () => {
  it("asks for the username, builds, deploys, tidies wrangler.jsonc and opens the wizard", async () => {
    shell.answers = [" @octocat "];
    await setup([], shell);
    assert.deepEqual(shell.questions, ["Your GitHub username: "]);
    assert.deepEqual(programs().slice(0, 3), [WHOAMI, "npx vite build", deploy("octocat")]);
    assert.match(programs()[3]!, /https:\/\/one-ai-memory\.me\.workers\.dev$/);
    assert.equal(repo.dirty, "");
    assert.match(shell.text, /Put back wrangler\.jsonc/);
    assert.match(shell.text, /Done! Finish the setup in your browser: https:\/\/one-ai-memory\.me\.workers\.dev/);
  });

  it("signs in first when needed, and says where to look when Wrangler gives no address", async () => {
    signedIn = false;
    targets = [];
    await setup(["octocat"], shell);
    assert.deepEqual(programs(), [WHOAMI, "npx wrangler login", "npx vite build", deploy("octocat")]);
    assert.match(shell.text, /Open the Worker's address shown by Wrangler above/);
  });

  it("keeps the owner's own changes to wrangler.jsonc", async () => {
    repo.write("wrangler.jsonc", WRANGLER.replace('"name": "one-ai-memory"', '"name": "my-memory"'));
    await setup(["octocat"], shell);
    assert.equal(repo.read("wrangler.jsonc"), PROVISIONED);
  });

  it("stops with a message when there is no terminal to answer, or the name can't be one", async () => {
    await stops(/Invalid GitHub username/);
    await stops(/Invalid GitHub username/, "octocat & calc");
    assert.deepEqual(shell.calls, []);
  });

  it("goes no further when a step fails", async () => {
    shell.failing = /vite build/;
    await stops(/The build failed/, "octocat");
    assert.deepEqual(programs(), [WHOAMI, "npx vite build"]);
    shell.failing = /wrangler deploy/;
    await stops(/The deploy failed/, "octocat");
  });

  it("remembers what is online, so an update deploys a version pulled by hand without asking", async () => {
    repo.git("remote", "add", "origin", repo.dir);
    repo.git("fetch", "--quiet", "origin");
    repo.git("branch", "--quiet", "--set-upstream-to=origin/main");
    await setup(["octocat"], shell);
    repo.commit("0.2.0", { "package.json": '{ "version": "0.2.0" }\n' });
    shell.forget();
    await update([], shell);
    assert.deepEqual(shell.questions, []);
    assert.match(shell.text, /went from 0\.1\.0 to 0\.2\.0/);
  });
});
