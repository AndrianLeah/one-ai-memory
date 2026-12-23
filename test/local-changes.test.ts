/**
 * Terminal installs (scripts/local-changes.ts): what `npm run setup` and
 * `npm run update` may find changed without the owner changing anything.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { onlyProvisionedIds, sortLocalChanges } from "../scripts/local-changes.ts";

const WRANGLER = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
const ID = "0123456789abcdef0123456789abcdef";

/** What `wrangler deploy` leaves after creating the KV namespace in a terminal: tabs, one key per line, the id. */
function writtenBack(text: string): string {
  return text
    .replace(/^( +)/gm, (spaces) => "\t".repeat(spaces.length / 2))
    .replace('{ "binding": "OAUTH_KV" }', `{\n\t\t\t"binding": "OAUTH_KV",\n\t\t\t"id": "${ID}"\n\t\t}`)
    .replace(/\n$/, "");
}

describe("local changes of a terminal install", () => {
  it("recognises a wrangler.jsonc that only gained the KV namespace's id", () => {
    const after = writtenBack(WRANGLER);
    assert.notEqual(after, WRANGLER);
    assert.match(after, new RegExp(`"id": "${ID}"`));
    assert.equal(onlyProvisionedIds(WRANGLER, after), true);
  });

  it("keeps any other change to wrangler.jsonc as the owner's", () => {
    const renamed = writtenBack(WRANGLER).replace('"name": "one-ai-memory"', '"name": "my-memory"');
    assert.equal(onlyProvisionedIds(WRANGLER, renamed), false);
    const withVar = WRANGLER.replace('"OWNER_GITHUB_LOGIN": ""', '"OWNER_GITHUB_LOGIN": "me"');
    assert.equal(onlyProvisionedIds(WRANGLER, withVar), false);
    assert.equal(onlyProvisionedIds(WRANGLER, "{ not json"), false);
    assert.equal(onlyProvisionedIds(WRANGLER, `// My notes on this file.\n${WRANGLER}`), false, "a comment alone is the owner's too");
  });

  it("puts back only wrangler.jsonc's id and package-lock.json, and stops on anything else", () => {
    const read = (path: string) =>
      path === "wrangler.jsonc" ? { committed: WRANGLER, current: writtenBack(WRANGLER) } : { committed: "{}", current: '{ "x": 1 }' };
    assert.deepEqual(sortLocalChanges(["wrangler.jsonc", "package-lock.json"], read), { restore: ["wrangler.jsonc", "package-lock.json"], mine: [] });
    assert.deepEqual(sortLocalChanges(["package-lock.json", "src/index.ts"], read), { restore: ["package-lock.json"], mine: ["src/index.ts"] });
    const edited = () => ({ committed: WRANGLER, current: WRANGLER.replace("2026-11-01", "2027-01-01") });
    assert.deepEqual(sortLocalChanges(["wrangler.jsonc"], edited), { restore: [], mine: ["wrangler.jsonc"] });
    assert.deepEqual(sortLocalChanges(["wrangler.jsonc"], () => ({ committed: WRANGLER, current: null })), { restore: [], mine: ["wrangler.jsonc"] });
  });
});
