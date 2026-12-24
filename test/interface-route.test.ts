/** The interface's addresses. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hrefOf, noteHref, parseRoute, type Route } from "../web/src/route.ts";

describe("addresses", () => {
  it("go to a page and back", () => {
    const routes: Route[] = [
      { page: "memory", path: null },
      { page: "memory", path: "projects/caffè 100%.md" },
      { page: "memory", path: "プロジェクト/ガイド.md" },
      { page: "proposals" },
      { page: "activity" },
      { page: "connections" },
      { page: "connection", id: "a1b2:c3/d4" },
      { page: "connect" },
      { page: "settings" },
    ];
    for (const route of routes) assert.deepEqual(parseRoute(hrefOf(route)), route);
    assert.equal(noteHref("projects/a b.md"), "/memory/projects/a%20b.md");
  });

  it("show today for what is not a page", () => {
    assert.deepEqual(parseRoute("/memory/"), { page: "memory", path: null });
    assert.deepEqual(parseRoute("/nothing"), { page: "memory", path: null });
    assert.deepEqual(parseRoute("/connections/"), { page: "connections" });
  });

  it("open even when they are cut or typed wrong", () => {
    assert.deepEqual(parseRoute("/memory/100%"), { page: "memory", path: "100%" });
    assert.deepEqual(parseRoute("/%E0%A4%A"), { page: "memory", path: null });
  });
});
