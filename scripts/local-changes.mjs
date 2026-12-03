// What `npm run setup` and `npm run update` may find changed in a terminal install
// without the owner having changed anything:
//
// - wrangler.jsonc: the first `wrangler deploy` in a terminal creates the KV namespace
//   and writes its id back into the file (reformatted, with tabs). Later deploys don't
//   need it: Wrangler finds the namespace through the deployed Worker's binding.
// - package-lock.json: `npm install` with another npm version can rewrite it.
//
// Both can be put back as git has them, so that `git pull` and the next update work.

import { stripJsonc } from "../src/update.ts";

/** Files that may change on their own in a terminal install. */
export const EXPECTED_CHANGES = ["wrangler.jsonc", "package-lock.json"];

/** wrangler.jsonc as data without its KV namespaces' ids (comments and formatting don't count), or null. */
function withoutKvIds(text) {
  let config;
  try {
    config = JSON.parse(stripJsonc(text));
  } catch {
    return null;
  }
  if (!config || typeof config !== "object" || Array.isArray(config)) return null;
  if (Array.isArray(config.kv_namespaces)) {
    config.kv_namespaces = config.kv_namespaces.map((kv) => {
      if (!kv || typeof kv !== "object") return kv;
      const { id: _id, ...rest } = kv;
      return rest;
    });
  }
  return config;
}

/** Whether wrangler.jsonc changed only by the ids of its KV namespaces, as Wrangler writes them back. */
export function onlyProvisionedIds(original, current) {
  const before = withoutKvIds(original);
  const after = withoutKvIds(current);
  return before !== null && after !== null && JSON.stringify(before) === JSON.stringify(after);
}

/**
 * Sorts the files changed in a clone into those that can be put back as git has them
 * and those the owner changed. `read(path)` gives { committed, current } texts.
 */
export function sortLocalChanges(paths, read) {
  const restore = [];
  const mine = [];
  for (const path of paths) {
    if (path === "package-lock.json") restore.push(path);
    else if (path === "wrangler.jsonc") {
      const { committed, current } = read(path);
      (committed !== null && current !== null && onlyProvisionedIds(committed, current) ? restore : mine).push(path);
    } else mine.push(path);
  }
  return { restore, mine };
}
