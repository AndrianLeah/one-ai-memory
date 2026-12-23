/**
 * `npm run update` (scripts/update.ts) when it can't be sure of something: whether the version in the folder is
 * online, or why git doesn't move the folder. It says what it knows, and what to type.
 */

import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { headCommit, recordDeployed } from "../scripts/deployed.ts";
import { answerWith, clone, cloneAgain, DEPLOY, fails, files, npm, project, releasesWithSteps, shell, update } from "./scripts-update-stage.ts";

const NEWEST = /already has the newest version/;

/** What the update before this version of the command did, or a git pull: the folder moves, and nothing is recorded. */
function moveByHand(version: string): void {
  clone.git("fetch", "--quiet", "--tags");
  clone.git("merge", "--quiet", "--ff-only", version);
}

describe("npm run update, in a folder already moved, with nothing recorded of what is online", () => {
  releasesWithSteps();

  it("says that it isn't known, shows the steps by hand and records the version only once deployed", async () => {
    moveByHand("v0.13.0");
    // The second time as the first: the first has recorded nothing.
    for (let run = 0; run < 2; run++) {
      await fails(/^Nothing was deployed/);
      assert.match(shell.text, /This folder has version 0\.13\.0, but whether it is online isn't known\./);
      assert.match(shell.text, /Steps to do by hand first, each only if the version online is older than its own:\n {2}0\.1\.0: Old steps\.\n {2}0\.11\.0: Run the setup again\.\n {2}0\.12\.0: Set the new secret\./);
      assert.match(shell.text, /This folder is a clone of your copy of the project/);
      assert.doesNotMatch(shell.text, NEWEST);
      assert.deepEqual([shell.questions, npm()], [["Install this version and deploy it to Cloudflare? [y/N] "], []]);
    }

    shell.italian = true;
    shell.answers = ["s"];
    shell.failing = /^npm run deploy/;
    await fails(/La pubblicazione non è riuscita/);
    assert.match(shell.text, /Questa cartella ha la versione 0\.13\.0, ma non so se è quella online\./);
    assert.match(shell.text, /Prima servono dei passaggi a mano, ognuno solo se la versione online è precedente alla sua:\n {2}0\.1\.0: Vecchi passaggi\.\n {2}0\.11\.0: Ripeti l'installazione\./);

    shell.italian = false;
    shell.answers = ["y"];
    await update();
    assert.deepEqual([shell.questions.length, npm()], [1, ["npm ci", DEPLOY]]);
    assert.match(shell.text, /Done: One AI Memory 0\.13\.0 is online\./);
    await update();
    assert.match(shell.text, NEWEST);
  });

  it("shows the steps of every version, however the folder moved: any older one may be online", async () => {
    const steps = /each only if the version online is older than its own:\n {2}0\.1\.0: Old steps\.\n {2}0\.11\.0: Run the setup again\.\n {2}0\.12\.0: Set the new secret\.$/m;
    // As in a new clone: git's log of its moves says nothing about what is online.
    rmSync(join(clone.dir, ".git", "logs"), { recursive: true });
    moveByHand("v0.12.0");
    // This run moves the folder too, and stops at the question; the next finds it moved.
    await fails(/^Nothing was deployed/);
    assert.match(shell.text, steps);
    shell.answers = ["y"];
    await update();
    assert.match(shell.text, steps);
    assert.match(shell.text, /Done: One AI Memory 0\.13\.0 is online\./);
  });

});

describe("npm run update, in a folder already moved, with a version recorded", () => {
  it("says which one was last put online from here, and goes on from it", async () => {
    recordDeployed(shell, headCommit(shell));
    moveByHand("v0.10.0");
    shell.italian = true;
    shell.failing = /^npm run deploy/;
    await fails(/La pubblicazione non è riuscita/);
    assert.match(shell.text, /L'ultima versione messa online da qui è la 0\.1\.0; questa cartella ha la 0\.10\.0: continuo da lì\./);

    shell.italian = false;
    await update();
    assert.match(shell.text, /The last version put online from here is 0\.1\.0; this folder has 0\.10\.0: going on from there\./);
    assert.deepEqual([shell.questions, npm()], [[], ["npm ci", DEPLOY]]);
    assert.match(shell.text, /went from 0\.1\.0 to 0\.10\.0/);
  });

  it("tells which commits when both are of the same version", async () => {
    recordDeployed(shell, clone.git("rev-parse", "HEAD"));
    clone.git("fetch", "--quiet", "--tags");
    const [release, main] = [project.git("rev-parse", "v0.10.0"), project.git("rev-parse", "main")];
    recordDeployed(shell, release);
    moveByHand(main);
    await update();
    assert.ok(shell.text.includes(`is 0.10.0 (${release.slice(0, 7)}); this folder has 0.10.0 (${main.slice(0, 7)}): going on from there.`), shell.text);
    assert.match(shell.text, /Done: One AI Memory 0\.10\.0 is online\./);
  });

  it("says so when it can't record what it put online: the next run won't know", async () => {
    recordDeployed(shell, headCommit(shell));
    shell.failing = /^git config --local oam\.deployed /;
    await update();
    assert.match(shell.text, /Couldn't note down that this version is online, so the next npm run update won't know it:\nit failed, says the test/);
    assert.match(shell.text, /Done: One AI Memory went from 0\.1\.0 to 0\.10\.0\./);
    shell.italian = true;
    shell.answers = ["s"];
    shell.failing = /^git config --local oam\.deployed /;
    await update();
    assert.match(shell.text, /Non sono riuscito a segnare che questa versione è online, quindi il prossimo npm run update non lo saprà:\nit failed, says the test/);
  });

  it("doesn't count a commit that git no longer has", async () => {
    recordDeployed(shell, "0123456789abcdef0123456789abcdef01234567");
    moveByHand("v0.10.0");
    await fails(/^Nothing was deployed/);
    assert.match(shell.text, /whether it is online isn't known/);
  });
});

/** Stops with this message, then types its commands, which must work. */
async function stopsAndIsPutRight(expected: RegExp, ...args: string[]): Promise<void> {
  const message = await fails(expected, ...args);
  const commands = message.split("\n").flatMap((line) => /^ {2}git (.+)$/.exec(line)?.[1] ?? []);
  assert.notEqual(commands.length, 0, message);
  for (const command of commands) clone.git(...command.split(" "));
  assert.ok(message.endsWith(`\n  npm run update${args.length ? ` -- ${args.join(" ")}` : ""}`), message);
  assert.deepEqual(npm(), []);
}
/** The project goes past its newest release, 0.10.0, only in this commit: an update must not take it. */
const UNRELEASED = "src/new.ts";

describe("npm run update, on a version and not on a branch", () => {
  const stopsAndIsPutBack = (version: string) => stopsAndIsPutRight(new RegExp(`^This folder is on a single version \\(${version.replaceAll(".", "\\.")}\\), not on a branch`));

  it("prints commands that work, and then asks, since the older version may be online", async () => {
    await update();
    clone.git("checkout", "--quiet", "v0.2.0");
    await stopsAndIsPutBack("0.2.0");
    shell.answers = ["y"];
    await update();
    assert.match(shell.text, /This folder has version 0\.10\.0, but whether it is online isn't known/);
    assert.deepEqual([shell.questions.length, npm()], [1, ["npm ci", DEPLOY]]);
    await update();
    assert.match(shell.text, NEWEST);
  });

  it("knows what is online when that is the version the folder was on, and not when it was a newer one", async () => {
    await update();
    clone.git("checkout", "--quiet", "v0.10.0");
    await stopsAndIsPutBack("0.10.0");
    await update();
    assert.match(shell.text, NEWEST);

    clone.git("checkout", "--quiet", "origin/main");
    await stopsAndIsPutBack("0.10.0");
    await fails(/^Nothing was deployed/);
    assert.match(shell.text, /This folder has version 0\.10\.0, but whether it is online isn't known/);
    assert.doesNotMatch(shell.text, NEWEST);
  });

  it("keeps a commit the owner made there, on a branch of its own when main exists", async () => {
    clone.git("fetch", "--quiet", "--tags");
    for (const name of ["main-2", "main-3"]) {
      clone.git("checkout", "--quiet", "v0.2.0");
      clone.commit("My domain", { "mine.txt": "x\n" });
      await stopsAndIsPutBack("0.2.0");
      assert.equal(clone.git("branch", "--show-current"), name);
      await stopsAndIsPutRight(/^Can't fast-forward: this folder has commits of its own/);
      shell.answers = ["y"];
      await update();
      assert.deepEqual([npm(), clone.log.slice(0, 2)], [["npm ci", DEPLOY], ["My domain", "0.10.0"]]);
    }
  });

  for (const [how, ...options] of [
    ["with every branch", "--branch=v0.2.0"],
    ["alone", "--branch=v0.2.0", "--depth=1"],
  ] as const) {
    it(`prints commands that work in a clone made at a version, ${how}`, async () => {
      cloneAgain(...options);
      await stopsAndIsPutBack("0.2.0");
      shell.answers = ["y"];
      await update();
      assert.doesNotMatch(shell.text, NEWEST);
      assert.deepEqual(npm(), ["npm ci", DEPLOY]);
      assert.equal(clone.git("rev-parse", "main"), project.git("rev-parse", "v0.10.0"), "the newest release, never past it");
    });
  }

  it("keeps in the command to type what was asked", async () => {
    clone.git("checkout", "--quiet", "--detach");
    await stopsAndIsPutRight(/^This folder is on a single version/, "octocat", "--main");
  });

  it("says it in Italian too", async () => {
    clone.git("checkout", "--quiet", "--detach");
    shell.italian = true;
    await fails(/^Questa cartella è ferma su una sola versione \(0\.1\.0\), non su un ramo\..*:\n {2}git switch main\n {2}npm run update$/);
  });
});

describe("npm run update, on a branch that follows nothing", () => {
  const FOLLOWS_NOTHING = /^The current branch doesn't track a remote branch/;

  it("prints commands that work", async () => {
    clone.git("branch", "--unset-upstream");
    await stopsAndIsPutRight(FOLLOWS_NOTHING);
    await update();
    assert.deepEqual(npm(), ["npm ci", DEPLOY]);
    clone.git("branch", "--unset-upstream");
    shell.italian = true;
    await fails(/^Il ramo attuale non segue nessun ramo remoto.*:\n {2}git branch --set-upstream-to=origin\/main\n {2}npm run update$/);
  });

  it("prints commands that work in a clone made at a version too, which doesn't know main", async () => {
    cloneAgain("--branch=v0.2.0", "--depth=1");
    clone.git("switch", "--quiet", "--create", "main");
    await stopsAndIsPutRight(FOLLOWS_NOTHING);
    shell.answers = ["y"];
    await update();
    assert.equal(clone.git("rev-parse", "HEAD"), project.git("rev-parse", "v0.10.0"));
  });
});

describe("npm run update, in a clone without the older commits", () => {
  it("downloads them, or git couldn't tell that main is past the newest release", async () => {
    cloneAgain("--depth=1");
    recordDeployed(shell, headCommit(shell));
    await update();
    assert.match(shell.text, NEWEST);
    assert.equal(clone.git("rev-parse", "--is-shallow-repository"), "false");

    cloneAgain("--depth=1");
    shell.answers = ["y"];
    await update("--main");
    assert.deepEqual(npm(), ["npm ci", DEPLOY]);
  });
});

describe("npm run update -- --main, with steps by hand not released yet", () => {
  it("shows them and asks", async () => {
    recordDeployed(shell, headCommit(shell));
    const { "CHANGELOG.md": changelog } = files(["0.10.0"], ["0.1.0", "Old steps. | Vecchi passaggi."]);
    project.git("checkout", "--quiet", "-B", "manual", "main");
    project.commit("Needs a bucket", { "CHANGELOG.md": changelog!.replace("## Unreleased\n", "## Unreleased\n\nManual: Create the bucket. | Crea il bucket.\n") });
    project.git("branch", "--force", "main", "manual");
    try {
      await fails(/^Nothing was deployed/, "--main");
      assert.match(shell.text, /This update needs steps by hand:\n {2}Not released yet: Create the bucket\.$/m);
      shell.italian = true;
      await fails(/^Non ho pubblicato niente/, "--main");
      assert.match(shell.text, /\n {2}Non ancora rilasciato: Crea il bucket\.$/m);
    } finally {
      project.git("branch", "--force", "main", "v0.11.0-beta");
      project.git("checkout", "--quiet", "main");
    }
  });
});

describe("npm run update, in the middle of the rebase it asks for", () => {
  releasesWithSteps();

  it("says to finish it, and then still knows that it doesn't know what is online", async () => {
    clone.commit("Mine", { "package.json": clone.read("package.json").replace("one-ai-memory", "mine") });
    clone.commit("Mine too", { "mine.txt": "x\n" });
    project.git("branch", "--force", "main", "manual");
    try {
      await assert.rejects(stopsAndIsPutRight(/^Can't fast-forward: this folder has commits of its own/), /could not apply/);
      await fails(/^A rebase isn't finished in this folder\..*git rebase --continue.*git rebase --abort/s);
      const solved = project.git("show", "v0.13.0:package.json").replace("one-ai-memory", "mine");
      clone.commit("Mine", { "package.json": `${solved}\n` });
      shell.italian = true;
      await fails(/^In questa cartella c'è un rebase non finito\..*git rebase --continue.*git rebase --abort/s);
      shell.italian = false;
      clone.git("-c", "core.editor=true", "rebase", "--continue");
      await fails(/^Nothing was deployed/);
      assert.match(shell.text, /This folder has version 0\.13\.0, but whether it is online isn't known/);
      assert.match(shell.text, / {2}0\.11\.0: Run the setup again\./);
    } finally {
      project.git("branch", "--force", "main", "v0.11.0-beta");
    }
  });
});

describe("npm run update, in a folder with commits of its own", () => {
  it("puts them on top of the newest release, and not of what comes after it", async () => {
    clone.commit("My domain", { "mine.txt": "x\n" });
    recordDeployed(shell, headCommit(shell));
    await stopsAndIsPutRight(/^Can't fast-forward: this folder has commits of its own/);
    await update();
    assert.deepEqual([npm(), clone.log.slice(0, 2)], [["npm ci", DEPLOY], ["My domain", "0.10.0"]]);
    assert.throws(() => clone.git("cat-file", "-e", `HEAD:${UNRELEASED}`));
  });

  it("puts them on top of the newest commit with --main", async () => {
    clone.commit("My domain", { "mine.txt": "x\n" });
    recordDeployed(shell, headCommit(shell));
    await stopsAndIsPutRight(/^Can't fast-forward: this folder has commits of its own/, "--main");
    await update("--main");
    clone.git("cat-file", "-e", `HEAD:${UNRELEASED}`);
    shell.italian = true;
    clone.git("reset", "--quiet", "--hard", "v0.2.0");
    clone.commit("Mine", { "mine.txt": "x\n" });
    await fails(/^Non riesco ad aggiornare solo in avanti: questa cartella ha commit suoi\..*:\n {2}git rebase v0\.10\.0\n {2}npm run update$/);
  });
});

describe("npm run update, when git stops halfway, as when a program holds a file open on Windows", () => {
  for (const [args, target] of [[[], "v0.10.0"], [["--main"], "main"]] as const) {
    it(`prints commands that finish the move${args.length ? " to the newest commit" : ""}, instead of taking what git wrote for the owner's edits`, async () => {
      recordDeployed(shell, headCommit(shell));
      answerWith((line) => {
        if (!line.startsWith("git merge ")) return undefined;
        clone.write("CHANGELOG.md", project.git("show", `${target}:CHANGELOG.md`));
        clone.write(UNRELEASED, "export {};\n");
        return { ok: false, out: "", err: "" };
      });
      await stopsAndIsPutRight(/^git stopped halfway: .*close the program/, ...args);
      answerWith(() => undefined);
      await update(...args);
      assert.deepEqual([clone.git("rev-parse", "HEAD"), shell.questions, npm()], [project.git("rev-parse", target), [], ["npm ci", DEPLOY]]);
    });
  }
});

describe("npm run update, when git refuses", () => {
  const COULD_NOT_MOVE = /^git couldn't move this folder to the new version: its message is above\. Once that is settled, run the same command again\./;

  it("says that git couldn't move the folder, not that it has commits of its own", async () => {
    clone.write("src/new.ts", "mine\n");
    await fails(COULD_NOT_MOVE, "--main");
    clone.write(".git/index.lock", "");
    await fails(COULD_NOT_MOVE);
    shell.italian = true;
    await fails(/^Git non è riuscito a spostare questa cartella alla nuova versione: il suo messaggio è qui sopra\. Quando è risolto, ripeti lo stesso comando\./);
    assert.deepEqual(npm(), []);
  });

  it("doesn't take the project's commits after a release for the owner's", async () => {
    await update("--main");
    clone.git("tag", "v0.13.0", clone.git("commit-tree", "v0.10.0^{tree}", "-p", "v0.10.0", "-m", "0.13.0"));
    await fails(COULD_NOT_MOVE);
  });

  it("says that the folder has commits of its own with --main too, and only that it can't download without a connection", async () => {
    clone.commit("Mine", { "mine.txt": "x\n" });
    await fails(/^Can't fast-forward: this folder has commits of its own/, "--main");
    clone.git("remote", "set-url", "origin", join(clone.dir, "gone"));
    await fails(/^Can't download from GitHub/, "--main");
    await fails(/^Can't download from GitHub/);
  });

  it("shows git's own words, unless they are that the folder isn't a clone", async () => {
    process.env.GIT_TEST_ASSUME_DIFFERENT_OWNER = "1";
    try {
      const message = await fails(/^git refuses to work in this folder:\nfatal: detected dubious ownership/);
      assert.match(message, /git config --global --add safe\.directory .*\nOnce that is settled, run the same command again\.$/s);
      shell.italian = true;
      await fails(/^Git si rifiuta di lavorare in questa cartella:\nfatal: detected dubious ownership.*\nQuando è risolto, ripeti lo stesso comando\.$/s);
    } finally {
      delete process.env.GIT_TEST_ASSUME_DIFFERENT_OWNER;
    }
    rmSync(join(clone.dir, ".git"), { recursive: true });
    // git answers in the computer's language, unless it is asked not to.
    answerWith((line, _args, { env }) => (line.startsWith("git rev-parse") && env?.LC_ALL !== "C" ? { ok: false, out: "", err: "fatal: non è un repository Git" } : undefined));
    await fails(/^This folder isn't a git clone of the project/);
  });
});
