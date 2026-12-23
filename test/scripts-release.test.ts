/**
 * `npm run release` (scripts/release.ts), in a temporary repository: what it commits, tags, publishes and
 * announces, and what it refuses. Nothing leaves this computer.
 */

import assert from "node:assert/strict";
import { basename } from "node:path";
import { describe, it } from "node:test";
import { main } from "../scripts/release.ts";
import { announced, bundles, CHANGELOG, leftFolders, online, onlineLog, origin, release, repo, shell, someoneElsePushes, state, stops, versionIn, whileAsking } from "./scripts-release-stage.ts";

describe("npm run release", () => {
  it("commits, tags, publishes and announces a version after a yes, and main follows", async () => {
    await release("y");
    assert.deepEqual(onlineLog(), ["Announce 0.2.0", "Release 0.2.0", "0.1.0"]);
    assert.equal(origin.git("rev-parse", "v0.2.0^{commit}"), origin.git("rev-parse", "main~1"));
    assert.equal(repo.git("rev-parse", "main"), origin.git("rev-parse", "main"));
    assert.equal(repo.dirty, "");

    const lock = JSON.parse(repo.read("package-lock.json")) as { version: string; packages: Record<string, { version: string }> };
    assert.deepEqual([versionIn("package.json"), lock.version, lock.packages[""]!.version, lock.packages["node_modules/x"]!.version], ["0.2.0", "0.2.0", "0.2.0", "3.0.0"]);
    assert.equal(versionIn("server.json"), "0.2.0", "the version the MCP Registry reads");
    assert.match(repo.read("CHANGELOG.md"), /## Unreleased\n\n### English\n\n### Italiano\n\n## 0\.2\.0 - \d{4}-\d\d-\d\d\n\n### English\n\n- A better search\./);

    const { latest, releases } = announced();
    assert.deepEqual([latest, releases.length, releases[0]!.notes.it], ["0.2.0", 2, ["Una ricerca migliore."]]);
    assert.match(online.notes!, /- A better search\./);
    assert.ok(online.notes!.includes(releases[0]!.sha256));
    assert.match(shell.text, /Released 0\.2\.0: .+\/releases\/tag\/v0\.2\.0$/m);
    assert.deepEqual(leftFolders().length, 1, "only the bundle's folder stays");
  });

  it("releases main's commits that GitHub doesn't have yet", async () => {
    repo.commit("Not pushed yet", { "src/mine.ts": "export {};\n" });
    await release("y");
    assert.deepEqual(onlineLog(), ["Announce 0.2.0", "Release 0.2.0", "Not pushed yet", "0.1.0"]);
    origin.git("cat-file", "-e", "v0.2.0:src/mine.ts");
  });

  it("commits LF line endings from a folder that has CRLF", async () => {
    repo.git("config", "core.autocrlf", "true");
    for (const path of ["package.json", "package-lock.json", "CHANGELOG.md", "docs/version.json"]) repo.write(path, repo.read(path).replaceAll("\n", "\r\n"));
    repo.git("add", "--all");
    await release("y");
    for (const path of ["package.json", "package-lock.json", "server.json", "CHANGELOG.md", "docs/version.json"]) assert.doesNotMatch(origin.git("show", `main:${path}`), /\r/, path);
    assert.match(repo.read("CHANGELOG.md"), /## 0\.2\.0 - .+\r\n/);
    assert.equal(repo.dirty, "");
  });

  it("changes nothing before the yes, nor after a no or with no terminal to answer", async () => {
    const untouched = state();
    for (const answer of ["n", undefined] as const) {
      whileAsking(() => assert.deepEqual(state(), untouched));
      await release(answer);
      assert.deepEqual(state(), untouched);
      assert.match(shell.text, /Nothing was done\.$/);
      assert.equal(shell.questions.length, 1);
    }
    assert.equal(basename(bundles[0]!), "one-ai-memory-0.2.0.tar.gz");
  });

  it("shows everything and changes nothing in a dry run, even where a real release would stop", async () => {
    repo.write("src/index.ts", "export const changed = 1;\n");
    const untouched = state();
    await release(undefined, "--dry-run");
    assert.deepEqual(state(), untouched);
    assert.match(shell.text, /! 1 file has uncommitted changes \(src\/index\.ts\)/);
    assert.match(shell.text, /"version": "0\.2\.0"/);
    assert.match(shell.text, /Dry run: nothing was tagged, pushed or published\.$/);
    assert.deepEqual(shell.questions, []);
    assert.deepEqual(shell.ran(/^git (fetch|push|tag -a)|^gh (auth|release)/), []);
  });

  describe("refuses", () => {
    /** Stops with this message before the question, and leaves no trace. */
    async function refuses(expected: RegExp, version = "0.2.0"): Promise<void> {
      const untouched = state();
      await stops(expected, () => main([version], shell));
      assert.deepEqual(state(), untouched);
      assert.deepEqual(leftFolders(), []);
      assert.deepEqual(shell.questions, []);
    }

    it("what isn't a version, or isn't newer", async () => {
      await stops(/^Usage/, () => main([], shell));
      await stops(/^Usage/, () => main(["0.2.0", "--force"], shell));
      await refuses(/is not a version/, "0.2.0-beta");
      await refuses(/must be greater than the current version, 0\.1\.0/, "0.0.9");
    });

    it("another branch, uncommitted changes, a main behind GitHub's", async () => {
      repo.write("src/index.ts", "export const changed = 1;\n");
      await refuses(/1 file has uncommitted changes/);
      repo.git("checkout", "--quiet", "--", "src/index.ts");
      repo.git("checkout", "--quiet", "-b", "other");
      await refuses(/Releases are made from main; this is the branch other/);
      repo.git("checkout", "--quiet", "--detach");
      await refuses(/this is a detached HEAD/);
      repo.git("checkout", "--quiet", "main");
      someoneElsePushes("Pushed by someone else", "src/theirs.ts");
      repo.git("fetch", "--quiet", "origin");
      await refuses(/main is behind GitHub's: git pull first/);
    });

    it("a tag that is taken, and says how to free one that is only here", async () => {
      repo.git("tag", "v0.2.0");
      await refuses(/The tag v0\.2\.0 already exists here\. .*git tag -d v0\.2\.0$/);
      repo.git("push", "--quiet", "origin", "v0.2.0");
      await refuses(/The tag v0\.2\.0 already exists on GitHub\./);
    });

    it("notes that aren't ready, in words and not with a crash", async () => {
      const withNotes = (change: (text: string) => string) => repo.commit("Notes", { "CHANGELOG.md": change(CHANGELOG) });
      withNotes((text) => text.replace("- A better search.\n", "").replace("- Una ricerca migliore.\n", ""));
      await refuses(/isn't ready:\n.*No notes under "### English"/);
      withNotes((text) => text.replace("- A better search.", "A better search."));
      await refuses(/^CHANGELOG\.md, line 4 of the section: notes are "- " bullets, found "A better search\."/);
      withNotes((text) => text.replace("## 0.1.0 -", "## 0.2.0 -"));
      await refuses(/^CHANGELOG\.md already has a "## 0\.2\.0" section/);
    });

    it("a JSON file that npm would write in another way", async () => {
      repo.commit("Indented by hand", { "server.json": JSON.stringify({ name: "one-ai-memory", version: "0.1.0" }, null, 4) });
      await refuses(/^server\.json is not written as this command writes it back/);
    });
  });
});
