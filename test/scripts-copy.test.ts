/**
 * Copying folders in the tests and the scripts: Node's cpSync ends the whole process on Windows when a path has a
 * letter such as "è" (a user's name is enough), so folders are copied with cp of node:fs/promises.
 */

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { Repo } from "./scripts-helpers.ts";

describe("copies of folders", () => {
  it("work from a folder with an accented letter", async () => {
    const parent = mkdtempSync(join(tmpdir(), "oam-copy-"));
    const dir = join(parent, "perché");
    mkdirSync(dir);
    const source = new Repo(dir);
    source.write("città/note.txt", "è\n");
    const copy = await source.copy();
    try {
      assert.equal(copy.read("città/note.txt"), "è\n");
    } finally {
      copy.remove();
      rmSync(parent, { recursive: true, force: true });
    }
  });

  it("never use cpSync", () => {
    const using = ["../test/", "../scripts/"].flatMap((folder) => {
      const url = new URL(folder, import.meta.url);
      return readdirSync(url, { recursive: true, encoding: "utf8" })
        .filter((name) => /\.(ts|mjs)$/.test(name) && /\bcpSync\s*[(,}]/.test(readFileSync(new URL(name.replaceAll("\\", "/"), url), "utf8")))
        .map((name) => folder.slice(3) + name);
    });
    assert.deepEqual(using, []);
  });
});
