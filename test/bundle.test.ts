/**
 * The update bundle (scripts/bundle.ts): built from this repository's HEAD and
 * from a throwaway repository with release tags, then read back with the
 * Worker's own tar reader.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { type Bundle, buildBundle, bundleFileName, createTar, type ReleaseManifest, removedPaths } from "../scripts/bundle.ts";
import { gitBlobSha } from "../src/bytes.ts";
import { isManagedPath, isReleaseVersion, isVersion, RELEASE_FILE } from "../src/release-format.ts";
import { parseTar } from "../src/tar.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const UNMANAGED = /^(docs|design|\.github)\//i;

function git(args: string[], cwd: string, env?: NodeJS.ProcessEnv, input?: string | Buffer): string {
  const result = spawnSync("git", args, { cwd, env, input, encoding: "utf8", maxBuffer: 1 << 28 });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout;
}

/** git ls-tree, parsed here independently of the builder: Map<path, { mode, sha }>. */
function lsTree(ref: string, cwd: string): Map<string, { mode: string; sha: string }> {
  const tree = new Map<string, { mode: string; sha: string }>();
  for (const record of git(["ls-tree", "-r", "-z", "--full-tree", ref], cwd).split("\0").filter(Boolean)) {
    const [meta, path] = record.split("\t") as [string, string];
    const [mode, , sha] = meta.split(" ") as [string, string, string];
    tree.set(path, { mode, sha });
  }
  return tree;
}

function unpack(bundle: Bundle): { manifest: ReleaseManifest; entries: ReturnType<typeof parseTar> } {
  const entries = parseTar(new Uint8Array(gunzipSync(bundle.bytes)));
  assert.equal(entries[0]?.path, RELEASE_FILE, "the release json comes first");
  const manifest = JSON.parse(new TextDecoder().decode(entries[0]!.bytes)) as ReleaseManifest;
  return { manifest, entries: entries.slice(1) };
}

const isGitCheckout = spawnSync("git", ["rev-parse", "--verify", "HEAD"], { cwd: ROOT }).status === 0;

describe("versions and paths", () => {
  it("releases exactly x.y.z, though installations read versions more leniently", () => {
    for (const version of ["0.0.0", "0.10.2", "12.0.7"]) assert.ok(isReleaseVersion(version), version);
    for (const loose of ["01.2.3", "1.2.3-beta"]) assert.deepEqual([isVersion(loose), isReleaseVersion(loose)], [true, false], loose);
    for (const bad of ["1.2", "v1.2.3", " 1.2.3", "1.2.3\n", "", null, 1]) assert.equal(isReleaseVersion(bad), false, JSON.stringify(bad));
  });

  it("lists every managed path of earlier releases that is gone now, once, sorted", () => {
    const removed = removedPaths(["a.ts", "src/x.ts"], [["a.ts", "old.ts", "docs/page.html", "src/x.ts"], ["b.ts", "a.ts", ".github/ci.yml"], ["old.ts"]]);
    assert.deepEqual(removed, ["b.ts", "old.ts"]);
    assert.deepEqual(removedPaths(["a"], []), []);
  });
});

describe("tar writer", () => {
  it("writes ustar with pax paths that the Worker's reader understands", () => {
    const long = `src/${"nested-folder/".repeat(9)}file.ts`;
    const files = [
      { path: "a.txt", bytes: new TextEncoder().encode("hello\r\n"), mode: "100644" },
      { path: long, bytes: new Uint8Array([0, 1, 2, 255]), mode: "100755" },
      { path: "web/città.ts", bytes: new Uint8Array(1500).fill(7), mode: "100644" },
      { path: "empty", bytes: new Uint8Array(0), mode: "100644" },
    ];
    assert.ok(long.length > 100);
    const tar = createTar(files, 1_700_000_000);
    assert.equal(tar.length % 10240, 0, "padded to whole tar records");
    const entries = parseTar(new Uint8Array(tar));
    assert.deepEqual(
      entries.map((entry) => entry.path),
      files.map((file) => file.path),
    );
    entries.forEach((entry, i) => assert.deepEqual(Buffer.from(entry.bytes), Buffer.from(files[i]!.bytes)));
  });
});

describe("bundle of this repository's HEAD", { skip: !isGitCheckout && "not a git checkout" }, () => {
  let bundle: Bundle;
  let manifest: ReleaseManifest;
  let entries: ReturnType<typeof parseTar>;
  let tree: Map<string, { mode: string; sha: string }>;

  before(() => {
    bundle = buildBundle({ version: "9.9.9", ref: "HEAD", cwd: ROOT, earlierRefs: [] });
    ({ manifest, entries } = unpack(bundle));
    tree = lsTree("HEAD", ROOT);
  });

  it("has a release json that matches what the builder returns", () => {
    assert.deepEqual(manifest, bundle.manifest);
    assert.equal(manifest.schema, 1);
    assert.equal(manifest.version, "9.9.9");
    // Without release tags, only the managed files deleted somewhere in HEAD's history.
    assert.ok(manifest.removed.every((path) => isManagedPath(path) && !manifest.files[path]), manifest.removed.join(", "));
    assert.deepEqual(buildBundle({ version: "9.9.9", ref: "HEAD", cwd: ROOT, earlierRefs: [], history: false }).manifest.removed, []);
    assert.equal(bundle.fileName, bundleFileName("9.9.9"));
    assert.equal(bundle.fileName, "one-ai-memory-9.9.9.tar.gz");
    assert.match(bundle.sha256, /^[0-9a-f]{64}$/);
  });

  it("lists every managed file of HEAD with git's blob sha and mode", () => {
    const managed = [...tree.keys()].filter((path) => !UNMANAGED.test(path)).sort();
    assert.deepEqual(Object.keys(manifest.files).sort(), managed);
    for (const path of managed) assert.deepEqual(manifest.files[path], tree.get(path), path);
  });

  it("leaves out docs/, design/ and .github/", () => {
    assert.ok([...tree.keys()].some((path) => path.startsWith("docs/")), "HEAD has docs/ files to leave out");
    assert.ok([...tree.keys()].some((path) => path.startsWith("design/")), "HEAD has design/ files to leave out");
    for (const entry of entries) assert.ok(!UNMANAGED.test(entry.path), entry.path);
  });

  it("holds the files at their repository paths, with no top-level folder", () => {
    assert.deepEqual(entries.map((entry) => entry.path).sort(), Object.keys(manifest.files).sort());
    for (const path of ["package.json", "wrangler.jsonc", "src/index.ts", "web/index.html"]) assert.ok(manifest.files[path], path);
    const tops = new Set(entries.map((entry) => entry.path.split("/")[0]));
    assert.ok(tops.has("package.json") && tops.has("src") && tops.has("web"), [...tops].join(", "));
  });

  it("keeps git's exact bytes, whatever the working tree's line endings", async () => {
    for (const entry of entries) assert.equal(await gitBlobSha(entry.bytes), manifest.files[entry.path]!.sha, entry.path);
  });

  it("stays within its size budget: every one-click update inflates all of it", () => {
    // The Worker inflates and reads the whole bundle on each update, within the Free plan's CPU time.
    // Measured at 2.7 MB of files, about 3 MB inflated with the tar's padding: the interface's texts in nine
    // languages 0.6, the rest of web/ 0.6, src/ 0.55, test/ 0.6 (a copy of the project keeps its tests),
    // package-lock.json 0.2. Past the budget, look for what grew before raising it.
    const inflated = gunzipSync(bundle.bytes).length;
    assert.ok(inflated < 3.25 * 1024 * 1024, `${(inflated / 1024 / 1024).toFixed(2)} MB inflated`);
  });

  it("gives the same bytes when built again", () => {
    assert.equal(buildBundle({ version: "9.9.9", ref: "HEAD", cwd: ROOT, earlierRefs: [] }).sha256, bundle.sha256);
  });

  it("is a tar that standard tools read too", (t) => {
    const tar = spawnSync("tar", ["-tzf", "-"], { input: bundle.bytes, encoding: "utf8", maxBuffer: 1 << 26 });
    if (tar.error || tar.status !== 0) return t.skip("no usable tar command");
    const listed = tar.stdout.split(/\r?\n/).filter(Boolean);
    assert.deepEqual(listed, [RELEASE_FILE, ...entries.map((entry) => entry.path)]);
  });
});

describe("bundle across release tags", { skip: !isGitCheckout && "not a git checkout" }, () => {
  let dir = "";
  let repo = "";
  // A repository of its own, without the user's or the system's git settings.
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Test",
    GIT_AUTHOR_EMAIL: "test@example.com",
    GIT_COMMITTER_NAME: "Test",
    GIT_COMMITTER_EMAIL: "test@example.com",
    GIT_AUTHOR_DATE: "2026-01-01T00:00:00Z",
    GIT_COMMITTER_DATE: "2026-01-01T00:00:00Z",
  };
  const run = (...args: string[]) => git(args, repo, env);
  const write = (path: string, content: string | Uint8Array) => {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), content);
  };
  const long = `src/${"very-long-folder-name/".repeat(5)}deep.ts`;

  before(() => {
    dir = mkdtempSync(join(tmpdir(), "oam-bundle-"));
    repo = join(dir, "repo");
    env.GIT_CONFIG_GLOBAL = join(dir, "gitconfig");
    writeFileSync(env.GIT_CONFIG_GLOBAL, "");
    mkdirSync(repo);
    run("init", "--quiet", "--initial-branch=main");

    // 0.1.0
    write("package.json", '{ "name": "one-ai-memory", "version": "0.1.0" }\n');
    write("src/a.ts", "export const a = 1;\n");
    write("src/old.ts", "export const old = 1;\n");
    write("docs/page.html", "<p>site</p>\n");
    write(".github/workflows/ci.yml", "on: push\n");
    write("scripts/tool.mjs", "#!/usr/bin/env node\n");
    run("add", "--all");
    run("add", "--chmod=+x", "scripts/tool.mjs");
    run("commit", "--quiet", "-m", "0.1.0");
    run("tag", "v0.1.0");

    // A release made elsewhere, newer than the one being built: not an earlier release.
    run("checkout", "--quiet", "-b", "future");
    write("src/future.ts", "export {};\n");
    run("add", "--all");
    run("commit", "--quiet", "-m", "1.0.0");
    run("tag", "v1.0.0");
    run("tag", "vnext"); // not a version: ignored
    run("checkout", "--quiet", "main");

    // 0.2.0
    rmSync(join(repo, "src/old.ts"));
    rmSync(join(repo, "docs/page.html"));
    write("src/b.ts", "export const b = 2;\n");
    run("add", "--all");
    run("commit", "--quiet", "-m", "0.2.0");
    run("tag", "v0.2.0");

    // Added and dropped between two releases: only a copy made from main in between has it.
    write("src/between.ts", "export {};\n");
    run("add", "--all");
    run("commit", "--quiet", "-m", "between releases");

    // 0.3.0, not tagged yet
    rmSync(join(repo, "src/between.ts"));
    rmSync(join(repo, "src/b.ts"));
    rmSync(join(repo, ".github/workflows/ci.yml"));
    run("mv", "src/a.ts", "src/c.ts");
    write("notes/crlf.txt", "one\r\ntwo\r\n");
    write("assets/blob.bin", new Uint8Array([0, 13, 10, 255, 254, 0]));
    write("web/città.ts", "export const città = 3;\n");
    write(long, "export {};\n");
    run("add", "--all");
    run("commit", "--quiet", "-m", "0.3.0");
  });

  after(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it("removes the managed files of every earlier release that are gone, and nothing else", () => {
    const { manifest } = unpack(buildBundle({ version: "0.3.0", ref: "HEAD", cwd: repo }));
    // src/old.ts went in 0.2.0, src/b.ts and src/a.ts in 0.3.0, src/between.ts was never in a release;
    // docs/ and .github/ are never managed; src/future.ts belongs to a newer release.
    assert.deepEqual(manifest.removed, ["src/a.ts", "src/b.ts", "src/between.ts", "src/old.ts"]);
    // Release tags alone would miss the file that came and went between them.
    assert.deepEqual(unpack(buildBundle({ version: "0.3.0", ref: "HEAD", cwd: repo, history: false })).manifest.removed, ["src/a.ts", "src/b.ts", "src/old.ts"]);
    assert.deepEqual(Object.keys(manifest.files).sort(), ["assets/blob.bin", "notes/crlf.txt", "package.json", "scripts/tool.mjs", long, "src/c.ts", "web/città.ts"].sort());
  });

  it("counts only the releases older than the one being built", () => {
    const { manifest } = unpack(buildBundle({ version: "0.2.0", ref: "v0.2.0", cwd: repo }));
    assert.deepEqual(manifest.removed, ["src/old.ts"]);
    assert.deepEqual(Object.keys(manifest.files).sort(), ["package.json", "scripts/tool.mjs", "src/a.ts", "src/b.ts"]);
    assert.deepEqual(unpack(buildBundle({ version: "0.1.0", ref: "v0.1.0", cwd: repo })).manifest.removed, []);
  });

  it("keeps modes, binary bytes, CRLF and long or non-ASCII paths exactly", async () => {
    const { manifest, entries } = unpack(buildBundle({ version: "0.3.0", ref: "HEAD", cwd: repo }));
    const tree = lsTree("HEAD", repo);
    assert.equal(manifest.files["scripts/tool.mjs"]!.mode, "100755");
    assert.equal(manifest.files["src/c.ts"]!.mode, "100644");
    for (const entry of entries) {
      assert.equal(manifest.files[entry.path]!.sha, tree.get(entry.path)!.sha, entry.path);
      assert.equal(await gitBlobSha(entry.bytes), tree.get(entry.path)!.sha, entry.path);
    }
    const byPath = new Map(entries.map((entry) => [entry.path, Buffer.from(entry.bytes)]));
    assert.deepEqual(byPath.get("notes/crlf.txt"), Buffer.from("one\r\ntwo\r\n"));
    assert.deepEqual(byPath.get("assets/blob.bin"), Buffer.from([0, 13, 10, 255, 254, 0]));
    assert.ok(byPath.has(long) && byPath.has("web/città.ts"));
  });

  it("uses replaced files as given", async () => {
    const pkg = Buffer.from('{ "name": "one-ai-memory", "version": "0.3.0" }\n');
    const changelog = Buffer.from("# Changelog\n");
    const bundle = buildBundle({ version: "0.3.0", ref: "HEAD", cwd: repo, overrides: { "package.json": pkg, "CHANGELOG.md": changelog } });
    const { manifest, entries } = unpack(bundle);
    const byPath = new Map(entries.map((entry) => [entry.path, Buffer.from(entry.bytes)]));
    assert.deepEqual(byPath.get("package.json"), pkg);
    assert.deepEqual(byPath.get("CHANGELOG.md"), changelog);
    assert.equal(manifest.files["package.json"]!.sha, git(["hash-object", "--stdin"], repo, env, pkg).trim());
    assert.equal(manifest.files["CHANGELOG.md"]!.sha, await gitBlobSha(changelog));
    assert.equal(manifest.files["CHANGELOG.md"]!.mode, "100644");
  });

  it("refuses what an update can't carry", () => {
    assert.throws(() => buildBundle({ version: "0.3", ref: "HEAD", cwd: repo }), /Not a version/);
    assert.throws(() => buildBundle({ version: "0.3.0", ref: "HEAD", cwd: repo, overrides: { "docs/x.html": Buffer.from("x") } }), /not a managed file/);
  });
});
