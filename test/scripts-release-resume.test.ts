/**
 * `npm run release` when a step fails, or when the folder changes meanwhile: before the push nothing has begun,
 * and after it the same command goes on from what GitHub has.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { main } from "../scripts/release.ts";
import { FAILED } from "./scripts-helpers.ts";
import { announced, bundles, cloneAgain, leftFolders, online, onlineLog, origin, release, repo, rightBefore, shell, someoneElsePushes, state, stops, whileAsking } from "./scripts-release-stage.ts";

/** The release is complete on GitHub, with these commits on its main: ours change only the files they are for, whatever is in the folder. */
function released(...log: string[]): void {
  assert.deepEqual(onlineLog(), log);
  const changedIn = (commit: string) => origin.git("show", "--name-only", "--format=%s", commit).split("\n").filter(Boolean);
  assert.deepEqual(changedIn("v0.2.0^{commit}"), ["Release 0.2.0", "CHANGELOG.md", "package-lock.json", "package.json", "server.json"]);
  assert.deepEqual(changedIn("main"), ["Announce 0.2.0", "docs/version.json"]);
  assert.equal(announced().latest, "0.2.0");
  assert.ok(online.notes && online.bundle && !online.draft);
  assert.ok(online.notes.includes(announced().releases[0]!.sha256));
}
/** What was released, and nothing else, is here too. */
function followed(): void {
  assert.equal(repo.git("rev-parse", "main"), origin.git("rev-parse", "main"));
  assert.equal(repo.dirty, "");
  assert.doesNotMatch(shell.text, /has not followed/);
}
/** Stops at a step that fails, after the yes. */
async function failsAt(step: RegExp, expected = /run the same command again/): Promise<void> {
  shell.failing = step;
  await stops(expected);
  assert.equal(shell.failing, null, "the step was reached");
}

describe("npm run release, when nothing has reached GitHub", () => {
  it("leaves no trace when the tag can't be made", async () => {
    repo.write("src/untracked.ts", "export {};\n");
    const untouched = state();
    await failsAt(/^git tag -a v0\.2\.0/, /^Nothing was pushed: the tag v0\.2\.0 couldn't be made\./);
    assert.deepEqual(state(), untouched);
    await release("y");
    released("Announce 0.2.0", "Release 0.2.0", "0.1.0");
  });

  it("leaves no trace when GitHub's main has moved, then releases after a pull", async () => {
    repo.commit("Not pushed yet", { "src/mine.ts": "export {};\n" });
    const untouched = state();
    whileAsking(() => someoneElsePushes("Pushed by someone else", "src/theirs.ts"));
    await stops(/^GitHub hasn't confirmed the push\. .*git pull.* run the same command again/);
    assert.deepEqual({ ...state(), online: null }, { ...untouched, online: null });
    assert.deepEqual(origin.git("tag", "--list", "v0.2.0"), "");

    repo.git("pull", "--quiet", "--rebase", "origin", "main");
    await release("y");
    released("Announce 0.2.0", "Release 0.2.0", "Not pushed yet", "Pushed by someone else", "0.1.0");
    followed();
  });

  describe("because the folder changed before the yes", () => {
    const changes: Array<[what: string, change: () => void]> = [
      ["a release file was edited", () => repo.write("CHANGELOG.md", repo.read("CHANGELOG.md").replace("A better", "A faster"))],
      ["a commit was made", () => void repo.commit("Fix seen in the bundle", { "src/fix.ts": "export {};\n" })],
      ["the last commit was amended", () => void repo.git("commit", "--quiet", "--amend", "-m", "Amended")],
      ["the folder went to another branch", () => void repo.git("switch", "--quiet", "--create", "fix")],
      ["the folder went to no branch", () => void repo.git("switch", "--quiet", "--detach")],
    ];
    for (const [what, change] of changes) {
      it(`does nothing when ${what}`, async () => {
        let changed: ReturnType<typeof state> | undefined;
        whileAsking(() => {
          change();
          changed = state();
        });
        await stops(/^Nothing was done: this folder has changed meanwhile\. Commit what is to be released on main, then run the same command again/);
        assert.deepEqual(state(), changed);
        assert.deepEqual(shell.ran(/^git (tag|push)|^gh release/), []);
      });
    }

    it("then releases what was corrected, once it is committed", async () => {
      whileAsking(() => repo.write("CHANGELOG.md", repo.read("CHANGELOG.md").replace("A better", "A faster")));
      await stops(/^Nothing was done/);
      repo.commit("Fix a note");
      await release("y");
      released("Announce 0.2.0", "Release 0.2.0", "Fix a note", "0.1.0");
      assert.deepEqual(announced().releases[0]!.notes.en, ["A faster search."]);
    });
  });
});

describe("npm run release, when the release commit is on GitHub", () => {
  it("has that version finished before a newer one, whose installations would never see its steps by hand", async () => {
    await failsAt(/^gh release create/);
    repo.commit("Notes", { "CHANGELOG.md": repo.read("CHANGELOG.md").replace("### English\n", "### English\n\n- A fix.\n").replace("### Italiano\n", "### Italiano\n\n- Una correzione.\n") });
    await stops(/v0\.2\.0 is on GitHub, but its release isn't finished: npm run release -- 0\.2\.0/, () => main(["0.2.1"], shell));
    await release("y");
    released("Announce 0.2.0", "Release 0.2.0", "0.1.0");
  });

  it("goes on when the push arrived but its answer didn't", async () => {
    const run = shell.run.bind(shell);
    shell.run = (command, args, options) => (args[1] === "--atomic" && run(command, args, options) ? FAILED : run(command, args, options));
    await stops(/^GitHub hasn't confirmed the push/);
    shell.run = run;
    await release("y");
    assert.match(shell.text, /finishing the release/);
    assert.deepEqual(shell.ran(/^git push/).length, 1, "only the announcement");
    released("Announce 0.2.0", "Release 0.2.0", "0.1.0");
    followed();
  });

  it("goes on when the GitHub release fails, from another computer too", async () => {
    await failsAt(/^gh release create/, /v0\.2\.0 is on GitHub, but its release isn't finished\. Fix the cause, then run the same command again/);
    assert.equal(announced().latest, "0.1.0");
    followed();
    cloneAgain();
    await release("y");
    assert.deepEqual(shell.questions, ["Publish the GitHub release and announce 0.2.0? [y/N] "]);
    released("Announce 0.2.0", "Release 0.2.0", "0.1.0");
    followed();
  });

  it("publishes a draft left on GitHub before announcing it, once it has its bundle", async () => {
    // gh makes a draft, uploads the bundle, then publishes: it stopped before the upload.
    await failsAt(/^gh release create/);
    Object.assign(online, { notes: "The notes.", draft: true });
    await failsAt(/^gh release edit/);
    assert.deepEqual(shell.ran(/^gh release (create|upload)/).length, 1);
    assert.deepEqual(online.bundle, readFileSync(bundles[0]!));
    assert.equal(announced().latest, "0.1.0");

    await release("y");
    assert.deepEqual(shell.ran(/^gh release (create|upload|edit)/).map((line) => line.split(" ")[2]), ["edit"]);
    assert.equal(online.draft, false);
    assert.equal(announced().latest, "0.2.0");
    assert.doesNotMatch(shell.text, /Already published/);
  });

  it("uploads a bundle the GitHub release lost, and refuses one that isn't the tag's", async () => {
    await failsAt(/^git push origin \w+:refs\/heads\/main$/);
    const right = online.bundle!;
    const folders = leftFolders();
    online.bundle = Buffer.from("something else");
    await stops(/is not the one built from v0\.2\.0/);
    assert.deepEqual(leftFolders(), folders, "a bundle that was never shown isn't kept");
    online.bundle = undefined;
    await release("y");
    assert.deepEqual(online.bundle, right);
    released("Announce 0.2.0", "Release 0.2.0", "0.1.0");
  });

  it("stops when GitHub doesn't say whether the release is there, instead of making a second one", async () => {
    await failsAt(/^gh release create/);
    await failsAt(/^gh release view/, /Can't tell whether v0\.2\.0 is released on GitHub already:\nit failed, says the test/);
    assert.deepEqual(shell.ran(/^gh release create/), []);
  });

  it("announces once, on top of what GitHub's main has by then", async () => {
    await failsAt(/^git push origin \w+:refs\/heads\/main$/);
    assert.equal(announced().latest, "0.1.0");
    someoneElsePushes("Pushed by someone else", "src/theirs.ts");
    await release("y");
    assert.match(shell.text, /Already published/);
    released("Announce 0.2.0", "Pushed by someone else", "Release 0.2.0", "0.1.0");
    followed();

    await release("y");
    assert.match(shell.text, /Already announced/);
    released("Announce 0.2.0", "Pushed by someone else", "Release 0.2.0", "0.1.0");
  });

  it("publishes nothing of what is done here meanwhile, and says main has not followed", async () => {
    rightBefore(/^gh release create/, () => repo.commit("Made during the upload", { "src/late.ts": "export {};\n" }));
    await release("y");
    released("Announce 0.2.0", "Release 0.2.0", "0.1.0");
    assert.match(shell.text, /! main here has not followed GitHub's.*git pull/);
    assert.deepEqual(repo.log, ["Made during the upload", "0.1.0"]);
    repo.git("pull", "--quiet", "--no-rebase", "--no-edit", "origin", "main");
    for (const path of ["src/late.ts", "docs/version.json"]) repo.git("cat-file", "-e", `main:${path}`);
  });

  it("keeps edits, what is staged and another branch as they are", async () => {
    rightBefore(/^gh release create/, () => {
      repo.git("switch", "--quiet", "--create", "next");
      repo.write("CHANGELOG.md", `${repo.read("CHANGELOG.md")}\nEdited.\n`);
      repo.write("src/draft.ts", "export {};\n");
      repo.git("add", "--", "src/draft.ts");
    });
    await release("y");
    released("Announce 0.2.0", "Release 0.2.0", "0.1.0");
    assert.equal(repo.git("branch", "--show-current"), "next");
    assert.deepEqual(repo.dirty.split("\n").sort(), [" M CHANGELOG.md", "A  src/draft.ts"]);
    assert.equal(repo.git("rev-parse", "main"), origin.git("rev-parse", "main"), "main follows from another branch too");
  });
});
