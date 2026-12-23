/**
 * `npm run update` (scripts/update.ts) in a temporary clone of a temporary project: which version it moves to,
 * what it does after a failure, and what it says first. npm is played by the test: nothing is installed or deployed.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { headCommit, recordDeployed } from "../scripts/deployed.ts";
import { answerWith, clone, DEPLOY, fails, npm, project, releasesWithSteps, shell, update, WRANGLER } from "./scripts-update-stage.ts";

describe("npm run update", () => {
  it("moves to the newest release, never past it, installs and deploys", async () => {
    await update("@octocat");
    assert.equal(clone.git("rev-parse", "HEAD"), project.git("rev-parse", "v0.10.0"));
    assert.deepEqual(npm(), ["npm ci", `${DEPLOY} --var OWNER_GITHUB_LOGIN:octocat`]);
    assert.match(shell.text, /Done: One AI Memory 0\.10\.0 is online\./);
    assert.deepEqual(shell.questions, []);
  });

  it("moves to the newest commit with --main", async () => {
    await update("--main");
    assert.equal(clone.git("rev-parse", "HEAD"), project.git("rev-parse", "main"));
    assert.deepEqual(npm(), ["npm ci", DEPLOY]);
  });

  it("asks before deploying again when there is nothing new, and says so in Italian too", async () => {
    await update();
    await update();
    assert.match(shell.text, /This folder already has the newest version \(0\.10\.0\), and it is the last one put online from here\./);
    assert.deepEqual([shell.questions, npm()], [["Deploy it to Cloudflare again (if you have put another one online since, for example)? [y/N] "], []]);
    shell.italian = true;
    shell.answers = ["sì"];
    await update();
    assert.match(shell.text, /Questa cartella ha già la versione più recente \(0\.10\.0\), ed è l'ultima messa online da qui\./);
    assert.deepEqual(npm(), ["npm ci", DEPLOY]);
  });

  it("puts back what changed on its own, and stops at the owner's changes and commits", async () => {
    clone.write("package-lock.json", "{ }\n");
    clone.write("wrangler.jsonc", WRANGLER.replace('{ "binding": "OAUTH_KV" }', '{ "binding": "OAUTH_KV", "id": "0123456789abcdef0123456789abcdef" }'));
    await update();
    assert.match(shell.text, /Put back package-lock\.json/);
    assert.match(shell.text, /Put back wrangler\.jsonc/);
    assert.equal(clone.dirty, "");

    clone.write("CHANGELOG.md", "mine\n");
    await fails(/There are changes not saved in git:\n {2}CHANGELOG\.md/);
    clone.git("checkout", "--quiet", "HEAD", "--", ".");
    clone.git("reset", "--quiet", "--hard", "v0.1.0");
    clone.commit("Mine", { "mine.txt": "x\n" });
    await fails(/Can't fast-forward: this folder has commits of its own/);
    assert.deepEqual(npm(), []);
  });

  it("refuses arguments it doesn't know and a branch that follows nothing", async () => {
    await fails(/Usage: npm run update/, "--latest");
    await fails(/Invalid GitHub username/, "not a name");
    clone.git("branch", "--unset-upstream");
    await fails(/doesn't track a remote branch/);
    assert.deepEqual(shell.ran(/^git (fetch|pull|merge)|^npm/), []);
  });

  it("says that git is missing when it is, not that the folder isn't a clone", async () => {
    answerWith((line) => (line.startsWith("git ") ? { ok: false, out: "", err: "spawnSync git ENOENT" } : undefined));
    await fails(/^git is needed, and must be on the PATH/);
    shell.italian = true;
    await fails(/^Serve git, e deve essere nel PATH/);
  });
});

describe("npm run update, after a failure", () => {
  for (const [step, failing, message] of [
    ["npm ci", /^npm ci$/, /npm ci failed/],
    ["the deploy", /^npm run deploy/, /The deploy failed/],
  ] as const) {
    it(`finishes the update when ${step} failed the first time, without asking`, async () => {
      // As npm run setup leaves it.
      recordDeployed(shell, headCommit(shell));
      shell.failing = failing;
      await fails(message);
      await update();
      assert.deepEqual(shell.questions, []);
      assert.deepEqual(npm(), ["npm ci", DEPLOY]);
      assert.match(shell.text, /The last version put online from here is 0\.1\.0; this folder has 0\.10\.0: going on from there\./);
      assert.match(shell.text, /went from 0\.1\.0 to 0\.10\.0/);

      await update();
      assert.equal(shell.questions.length, 1, "finished: from here on it asks");
      assert.deepEqual(npm(), []);
    });
  }
});

describe("npm run update, after going back a version by hand", () => {
  it("deploys without asking, and doesn't say which version was online", async () => {
    await update();
    clone.git("reset", "--quiet", "--hard", "v0.2.0");
    await update();
    assert.deepEqual([shell.questions, npm()], [[], ["npm ci", DEPLOY]]);
    assert.match(shell.text, /Done: One AI Memory 0\.10\.0 is online\./);
  });

  it("no longer takes the newest version for the one online when the deploy failed", async () => {
    await update();
    clone.git("reset", "--quiet", "--hard", "v0.2.0");
    shell.failing = /^npm run deploy/;
    await fails(/The deploy failed/);
    shell.answers = ["y"];
    await update();
    assert.match(shell.text, /This folder has version 0\.10\.0, but whether it is online isn't known\./);
    assert.deepEqual([shell.questions.length, npm()], [1, ["npm ci", DEPLOY]]);
  });

  it("asks whether to deploy the newest release when the folder went back to it from main", async () => {
    await update("--main");
    clone.git("reset", "--quiet", "--hard", "v0.10.0");
    await fails(/^Nothing was deployed/);
    assert.match(shell.text, /This folder has version 0\.10\.0, but whether it is online isn't known\./);
  });
});

describe("npm run update, to releases with steps by hand", () => {
  releasesWithSteps();

  it("shows the steps of every release on the way before installing, and stops at a no", async () => {
    recordDeployed(shell, headCommit(shell));
    await fails(/Nothing was deployed/);
    assert.match(shell.text, /0\.11\.0: Run the setup again\.\n.*0\.12\.0: Set the new secret\./);
    assert.doesNotMatch(shell.text, /Old steps/);
    assert.equal(shell.questions.length, 1);
    assert.deepEqual(npm(), []);

    // The next run shows them again: nothing was deployed.
    shell.italian = true;
    shell.answers = ["s"];
    await update();
    assert.match(shell.text, /0\.11\.0: Ripeti l'installazione\.\n.*0\.12\.0: Imposta il nuovo segreto\./);
    assert.deepEqual([shell.questions.length, npm()], [1, ["npm ci", DEPLOY]]);

    shell.italian = false;
    await update();
    assert.doesNotMatch(shell.text, /Set the new secret/);
  });
});
