// What `npm run setup` and `npm run update` may find changed in a terminal install
// without the owner having changed anything:
//
// - wrangler.jsonc: the first `wrangler deploy` in a terminal creates the KV namespace
//   and writes its id back into the file (reformatted, with tabs). Later deploys don't
//   need it: Wrangler finds the namespace through the deployed Worker's binding.
// - package-lock.json: `npm install` with another npm version can rewrite it.
//
// Both can be put back as git has them, so that `git pull` and the next update work.

import { stripJsonc } from "../src/update/wrangler.ts";

/** wrangler.jsonc as data (comments and formatting don't count), or null. */
function configOf(text: string): object | null {
  try {
    const config: unknown = JSON.parse(stripJsonc(text));
    return config && typeof config === "object" && !Array.isArray(config) ? config : null;
  } catch {
    return null;
  }
}

function withoutKvIds(config: object): object {
  if (!("kv_namespaces" in config) || !Array.isArray(config.kv_namespaces)) return config;
  return { ...config, kv_namespaces: config.kv_namespaces.map((kv: unknown) => (kv && typeof kv === "object" ? { ...kv, id: undefined } : kv)) };
}

/** Whether wrangler.jsonc changed by the ids of its KV namespaces, as Wrangler writes them back, and by no other setting. */
export function onlyProvisionedIds(original: string, current: string): boolean {
  const [before, after] = [configOf(original), configOf(current)];
  if (!before || !after) return false;
  const same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);
  return !same(before, after) && same(withoutKvIds(before), withoutKvIds(after));
}

/** A changed file's text as git has it and as it is in the folder (null: not there). */
export interface FileVersions {
  committed: string | null;
  current: string | null;
}

/** Sorts the files changed in a clone into those that can be put back as git has them and those the owner changed. */
export function sortLocalChanges(paths: string[], read: (path: string) => FileVersions): { restore: string[]; mine: string[] } {
  const restore: string[] = [];
  const mine: string[] = [];
  for (const path of paths) {
    if (path === "package-lock.json") restore.push(path);
    else if (path === "wrangler.jsonc") {
      const { committed, current } = read(path);
      (committed !== null && current !== null && onlyProvisionedIds(committed, current) ? restore : mine).push(path);
    } else mine.push(path);
  }
  return { restore, mine };
}
