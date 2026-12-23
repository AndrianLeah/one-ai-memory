import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveLink } from "../src/links.ts";
import { canSee } from "../src/access.ts";
import { isProtected } from "../src/protection.ts";
import { archivedPath, isLessons, isProject, memoryLangOf, restoredPath } from "../src/vocabulary.ts";

describe("where notes are", () => {
  it("archives a project with the folder it is in, and brings it back there", () => {
    assert.equal(archivedPath("projects/work/beta.md", "en"), "archive/work/beta.md");
    assert.equal(restoredPath("archive/work/beta.md", "en"), "projects/work/beta.md");
    assert.equal(archivedPath("progetti/beta.md", "it"), "archivio/beta.md");
    assert.equal(archivedPath("projects/beta.md", "it"), "archivio/beta.md", "a folder named in another language counts too");
  });

  it("reads a name the same way however its accents are written: macOS keeps them as separate characters", () => {
    const mac = (path: string) => path.normalize("NFD");
    assert.equal(isProtected(mac("Règles/così.md"), ["règles/"]), true);
    assert.equal(isProtected(mac("così.md"), ["così.md"]), true);
    assert.equal(canSee(mac("Àmbiti/uno.md"), ["Àmbiti/"], []), true);
    assert.equal(canSee(mac("제안.md"), ["다른/"], ["제안.md"]), true);
    assert.equal(isLessons(mac("lições.md")), true);
    assert.equal(isProject(mac("프로젝트/앱.md")), true);
    assert.equal(memoryLangOf([mac("프로젝트/앱.md")]), "ko");
    assert.equal(archivedPath(mac("프로젝트/앱.md"), "ko"), archivedPath("프로젝트/앱.md", "ko"));
  });

  it("follows links from the memory's root, then from the note's folder", () => {
    const paths = new Set(["context.md", "projects/a.md", "projects/caffè.md", "b.md"]);
    assert.equal(resolveLink("projects/a.md", "../context.md", paths), "context.md");
    assert.equal(resolveLink("projects/a.md", "caff%C3%A8.md", paths), "projects/caffè.md");
    assert.equal(resolveLink("projects/a.md", "b.md", paths), "b.md");
    assert.equal(resolveLink("projects/a.md", "100%.md", paths), "100%.md", "a wrong encoding is kept as written");
  });
});
