/** The memory's repository: several notes in one commit, writes that meet someone else's, and GitHub's refusals. */

import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { ConflictError, GithubAccessError, HttpError, MemoryError } from "../src/errors.ts";
import { MAX_FILE_BYTES } from "../src/guard.ts";
import { GitHubStore } from "../src/store.ts";
import { FakeGitHub, FakeKV } from "./helpers.ts";

const by = { message: "Change\n\nvia: me · web", author: { name: "me", email: "me@example.com" } };

let github: FakeGitHub;
let store: GitHubStore;
const newStore = (access: "app" | "token" = "app") =>
  new GitHubStore({ repo: github.repo, branch: "main", token: github.token, cache: new FakeKV(), fetch: github.fetch, access });
const versionOf = async (path: string) => (await store.read(path))!.version;

beforeEach(() => {
  github = new FakeGitHub({ "a.md": "# A\n", "b.md": "# B\n", "c.md": "# C\n" });
  store = newStore();
});

describe("several notes in one commit", () => {
  it("creates, changes and deletes them together, and knows the result without reading GitHub again", async () => {
    const commits = github.commits.length;
    const { versions } = await store.commitFiles(
      [
        { path: "a.md", content: "# A2\n", version: await versionOf("a.md") },
        { path: "b.md", content: null, version: await versionOf("b.md") },
        { path: "d.md", content: "# D\n" },
      ],
      by,
    );
    assert.equal(github.commits.length, commits + 1);
    assert.deepEqual([github.text("a.md"), github.text("b.md"), github.text("d.md")], ["# A2\n", undefined, "# D\n"]);
    const downloads = github.count("GET /tarball/");
    assert.equal((await store.read("a.md"))?.content, "# A2\n");
    assert.equal((await store.read("a.md"))?.version, versions["a.md"]);
    assert.equal(await store.read("b.md"), undefined);
    assert.equal(github.count("GET /tarball/"), downloads);
  });

  it("writes nothing when one of them changed since it was read, or a new one already exists", async () => {
    const version = await versionOf("a.md");
    github.externalEdit("a.md", "# Mine\n");
    store = newStore();
    const commits = github.commits.length;
    await assert.rejects(store.commitFiles([{ path: "b.md", content: null, version: await versionOf("b.md") }, { path: "a.md", content: "x", version }], by), ConflictError);
    await assert.rejects(store.commitFiles([{ path: "c.md", content: "x" }], by), ConflictError);
    assert.equal(github.commits.length, commits);
  });

  it("starts again from the new commit when someone else wrote another note meanwhile", async () => {
    const changes = [{ path: "a.md", content: "# A2\n", version: await versionOf("a.md") }, { path: "b.md", content: null, version: await versionOf("b.md") }];
    github.beforeWrite = () => github.externalEdit("c.md", "# Theirs\n");
    await store.commitFiles(changes, by);
    assert.deepEqual([github.text("a.md"), github.text("b.md"), github.text("c.md")], ["# A2\n", undefined, "# Theirs\n"]);
  });

  it("leaves everything as it was when GitHub fails halfway", async () => {
    const changes = [{ path: "a.md", content: "# A2\n", version: await versionOf("a.md") }, { path: "b.md", content: null, version: await versionOf("b.md") }];
    for (const call of ["POST /git/trees", "POST /git/commits", "PATCH /git/refs"]) {
      github.failures.push({ call, status: 502 });
      await assert.rejects(store.commitFiles(changes, by), /502/);
      assert.deepEqual([github.text("a.md"), github.text("b.md")], ["# A\n", "# B\n"], call);
    }
    await store.commitFiles(changes, by);
    assert.equal(github.text("a.md"), "# A2\n");
  });
});

describe("a note the server doesn't read (too large, or a link)", () => {
  const large = `# Large\n\n${"x".repeat(MAX_FILE_BYTES)}`;

  it("is never taken for a missing one, also from the cache", async () => {
    github.externalEdit("large.md", large);
    const cache = new FakeKV();
    for (let i = 0; i < 2; i++) {
      store = new GitHubStore({ repo: github.repo, branch: "main", token: github.token, cache, fetch: github.fetch });
      const unread = (error: unknown) => error instanceof MemoryError && error.owner?.key === "noteUnread" && /large\.md/.test(error.message);
      await assert.rejects(store.commitFiles([{ path: "large.md", content: "x" }], by), unread);
      await assert.rejects(store.put("large.md", "x", by), unread);
      await assert.rejects(store.append("large.md", "x", by), unread);
    }
    await store.seed({ "large.md": "# Starter\n", "new.md": "# New\n" }, by);
    assert.deepEqual([github.text("large.md"), github.text("new.md")], [large, "# New\n"]);
  });
});

describe("writing one note while the branch moves", () => {
  it("tries again when GitHub refuses the write but the note is still the one that was read", async () => {
    const message = "is at 1111111 but expected 2222222";
    const version = await versionOf("a.md");
    github.failures.push({ call: "PUT /contents/a.md", status: 409, message });
    await store.put("a.md", "# A2\n", { version, ...by });
    assert.equal(github.text("a.md"), "# A2\n");
    github.failures.push({ call: "PUT /contents/d.md", status: 409, message });
    await store.put("d.md", "# D\n", by);
    github.failures.push({ call: "DELETE /contents/b.md", status: 409, message });
    await store.remove("b.md", { version: await versionOf("b.md"), ...by });
    assert.equal(github.text("b.md"), undefined);
  });

  it("still refuses to overwrite a note that changed", async () => {
    const version = await versionOf("a.md");
    github.externalEdit("a.md", "# Theirs\n");
    await assert.rejects(store.put("a.md", "# Mine\n", { version, ...by }), ConflictError);
    await assert.rejects(store.remove("a.md", { version, ...by }), ConflictError);
    assert.equal(github.text("a.md"), "# Theirs\n");
  });
});

describe("GitHub's refusals", () => {
  /** What the owner reads and with which status; assistants get the English message. */
  const refusal = async (status: number, access: "app" | "token" = "app", message = "Nope") => {
    store = newStore(access);
    github.failures.push({ call: "GET /commits/main", status, message });
    const error = await store.snapshot().catch((e: unknown) => e);
    assert.ok(error instanceof MemoryError, String(error));
    return error;
  };

  it("say what happened to the assistant, and to the owner in their language", async () => {
    assert.equal((await refusal(401)).owner?.key, "githubRefused");
    assert.equal((await refusal(403)).owner?.key, "githubRefused");
    assert.equal((await refusal(429)).owner?.key, "githubBusy");
    assert.equal((await refusal(403, "app", "API rate limit exceeded for installation")).owner?.key, "githubBusy");
    assert.equal((await refusal(404)).owner?.key, "memoryMissing");
    assert.equal((await refusal(409)).owner?.key, "memoryEmpty");
    assert.equal((await refusal(401)).owner?.status, 503);
    assert.match((await refusal(401, "token")).message, /GITHUB_TOKEN/);
    assert.match((await refusal(404, "token")).message, /MEMORY_REPO/);
    assert.match((await refusal(403)).message, /settings\/installations/);
  });

  it("say that the memory's branch is gone, renamed or deleted on GitHub", async () => {
    store = new GitHubStore({ repo: github.repo, branch: "trunk", token: github.token, fetch: github.fetch });
    for (const read of [() => store.snapshot(), () => store.isEmpty()]) {
      await assert.rejects(read, (error) => error instanceof MemoryError && error.owner?.key === "memoryMissing" && error.owner.extra.branch === "trunk");
    }
  });

  it("a failure of GitHub's is not the memory's fault", async () => {
    github.failures.push({ call: "GET /commits/main", status: 502 });
    await assert.rejects(store.snapshot(), (error: Error) => !(error instanceof MemoryError) && /502/.test(error.message));
  });

  it("have one kind of error for each reader", () => {
    assert.ok(!(new GithubAccessError("no", 403) instanceof MemoryError));
    assert.equal(new MemoryError("for the assistant", new HttpError(400, "tooBig")).owner?.key, "tooBig");
  });
});
