/** An answer the page already has, changed by what a write said: it shows at once, and is still read again. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createCache } from "../web/src/api/cache.ts";

const settled = () => new Promise<void>((resolve) => setTimeout(resolve));
const KEY = "GET /api/file?path=a.md";

function world() {
  const answers: Array<(data: unknown) => Promise<void>> = [];
  const cache = createCache({ load: () => new Promise((resolve) => answers.push((data) => (resolve(data), settled()))) });
  return { cache, answers };
}

describe("a cached answer that is changed in place", () => {
  it("shows at once; marked as old before or after, it is read again", async () => {
    const { cache, answers } = world();
    cache.ensure(KEY);
    await answers[0]!({ version: "v1" });
    cache.invalidate(KEY);
    cache.change(KEY, () => ({ version: "v2" }));
    assert.deepEqual(cache.read(KEY).data, { version: "v2" });
    cache.ensure(KEY);
    assert.equal(answers.length, 2);
  });

  it("is not put back by an answer that was on its way", async () => {
    const { cache, answers } = world();
    cache.ensure(KEY);
    await answers[0]!({ version: "v1" });
    void cache.reload(KEY);
    cache.change(KEY, () => ({ version: "v2" }));
    await answers[1]!({ version: "v1" });
    assert.deepEqual(cache.read(KEY).data, { version: "v2" });
    cache.ensure(KEY);
    await answers[2]!({ version: "v2", protected: true });
    assert.deepEqual(cache.read(KEY).data, { version: "v2", protected: true }, "what was on its way is asked again");
  });

  it("is nothing where there is no answer yet", () => {
    const { cache, answers } = world();
    cache.change(KEY, () => assert.fail("nothing to change"));
    assert.equal(cache.read(KEY).data, undefined);
    assert.equal(answers.length, 0);
  });
});
