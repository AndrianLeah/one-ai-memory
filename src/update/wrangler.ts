/** wrangler.jsonc in the owner's copy: the release's file with the values that are the owner's. */

import { escapeRegex } from "../text.ts";

/** wrangler.jsonc to plain JSON: comments and trailing commas go; strings are kept as they are. */
export function stripJsonc(text: string): string {
  let plain = "";
  for (let i = 0; i < text.length; ) {
    const c = text[i]!;
    if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      plain += text.slice(i, j + 1);
      i = j + 1;
    } else if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
    } else if (c === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end === -1 ? text.length : end + 2;
    } else {
      plain += c;
      i++;
    }
  }
  let out = "";
  for (let i = 0; i < plain.length; ) {
    const c = plain[i]!;
    if (c === '"') {
      let j = i + 1;
      while (j < plain.length && plain[j] !== '"') j += plain[j] === "\\" ? 2 : 1;
      out += plain.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (c === ",") {
      let j = i + 1;
      while (j < plain.length && /\s/.test(plain[j]!)) j++;
      if (plain[j] === "}" || plain[j] === "]") {
        i++;
        continue;
      }
    }
    out += c;
    i++;
  }
  return out;
}

type WranglerConfig = Record<string, unknown> & { name?: unknown; vars?: unknown; kv_namespaces?: unknown };

/** wrangler.jsonc as an object, or null when it isn't one. */
export function parseWrangler(text: string | null): WranglerConfig | null {
  if (text === null) return null;
  try {
    const config = JSON.parse(stripJsonc(text)) as unknown;
    return config && typeof config === "object" && !Array.isArray(config) ? (config as WranglerConfig) : null;
  } catch {
    return null;
  }
}

const objectOf = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** The copy's own values: the Worker name and OWNER_GITHUB_LOGIN, as the Deploy form wrote them. */
export function wranglerValues(text: string): { name?: string; owner?: string } {
  const config = parseWrangler(text);
  if (!config) return {};
  const owner = objectOf(config.vars).OWNER_GITHUB_LOGIN;
  return { name: typeof config.name === "string" ? config.name : undefined, owner: typeof owner === "string" ? owner : undefined };
}

/** Upstream's wrangler.jsonc keeps these on one line each, in this format: checkWranglerFormat (and a test) guards it. */
const NAME_LINE = /^([ \t]*)"name": "(?:[^"\\\r\n]|\\.)*"(,?)([ \t]*\r?)$/m;

const OWNER_LINE = /^([ \t]*)"OWNER_GITHUB_LOGIN": "(?:[^"\\\r\n]|\\.)*"(,?)([ \t]*\r?)$/m;

/** A KV binding without an id, alone on its line: `{ "binding": "OAUTH_KV" }`. */
const kvLine = (binding: string) => new RegExp(`\\{ "binding": ${escapeRegex(JSON.stringify(binding))} \\}`);

/** Top-level settings of the copy kept when upstream has none: where the owner serves the Worker. */
const KEPT_TOP_LEVEL = ["routes", "route"];

/** Adds lines after a matched line, keeping its indentation, its comma and its line ending. */
function addLinesAfter(text: string, line: RegExp, extra: Array<[string, unknown]>): string {
  if (extra.length === 0) return text;
  return text.replace(line, (all: string, indent: string, comma: string, tail: string) => {
    const head = all.slice(0, all.length - comma.length - tail.length);
    const lines = extra.map(([key, value]) => `${indent}${JSON.stringify(key)}: ${JSON.stringify(value)}`);
    return [head, ...lines].map((line, i) => `${line}${i < lines.length ? "," : comma}${tail}`).join("\n");
  });
}

/**
 * The new upstream wrangler.jsonc with the copy's own settings put back: its Worker
 * name and OWNER_GITHUB_LOGIN (upstream's when not found), the ids of its KV
 * namespaces (by binding), its routes, and the variables it added.
 */
export function mergeWrangler(upstream: string, copy: string | null): string {
  const mine = parseWrangler(copy);
  if (!mine) return upstream;
  const theirs = parseWrangler(upstream) ?? {};
  const values = wranglerValues(copy!);
  let text = upstream;
  const put = (line: RegExp, key: string, value: string | undefined) => {
    if (value === undefined) return;
    text = text.replace(line, (_all, indent: string, comma: string, tail: string) => `${indent}"${key}": ${JSON.stringify(value)}${comma}${tail}`);
  };
  put(NAME_LINE, "name", values.name);
  put(OWNER_LINE, "OWNER_GITHUB_LOGIN", values.owner);
  // The KV namespaces' ids, when the copy has them (Wrangler writes them back after creating one).
  for (const kv of Array.isArray(mine.kv_namespaces) ? mine.kv_namespaces : []) {
    const { binding, id } = objectOf(kv);
    if (typeof binding !== "string" || typeof id !== "string" || !/^[0-9a-f]{32}$/i.test(id)) continue;
    text = text.replace(kvLine(binding), `{ "binding": ${JSON.stringify(binding)}, "id": ${JSON.stringify(id)} }`);
  }
  // The variables the copy added: after OWNER_GITHUB_LOGIN.
  const upstreamVars = objectOf(theirs.vars);
  const addedVars = Object.entries(objectOf(mine.vars)).filter(([key]) => !(key in upstreamVars));
  text = addLinesAfter(text, OWNER_LINE, addedVars);
  // Routes or a custom domain: after the name.
  text = addLinesAfter(text, NAME_LINE, KEPT_TOP_LEVEL.filter((key) => key in mine && !(key in theirs)).map((key) => [key, mine[key]]));
  return text;
}

/**
 * Whether upstream's wrangler.jsonc keeps the format mergeWrangler relies on: a copy's
 * values all land, and nothing else changes. A problem to fix before releasing, or null.
 */
export function checkWranglerFormat(upstream: string): string | null {
  const config = parseWrangler(upstream);
  if (!config) return "wrangler.jsonc is not a JSON object.";
  const bindings = (Array.isArray(config.kv_namespaces) ? config.kv_namespaces : []).map((kv) => objectOf(kv).binding).filter((b): b is string => typeof b === "string");
  const id = "0123456789abcdef0123456789abcdef";
  const routes = [{ pattern: "memory.sentinel.example", custom_domain: true }];
  const sentinel = {
    name: "sentinel-name",
    routes,
    kv_namespaces: bindings.map((binding) => ({ binding, id })),
    vars: { OWNER_GITHUB_LOGIN: "sentinel-owner", SENTINEL_VAR: "sentinel" },
  };
  const merged = parseWrangler(mergeWrangler(upstream, JSON.stringify(sentinel)));
  if (!merged) return "Merging a copy's values into wrangler.jsonc gives invalid JSONC.";
  const problems: string[] = [];
  const vars = objectOf(merged.vars);
  if (merged.name !== sentinel.name) problems.push('the top-level "name" is not on its own line as `"name": "…",`');
  if (vars.OWNER_GITHUB_LOGIN !== "sentinel-owner") problems.push('vars.OWNER_GITHUB_LOGIN is not on its own line as `"OWNER_GITHUB_LOGIN": "…"`');
  if (vars.SENTINEL_VAR !== "sentinel") problems.push("a copy's own variables can't be added after OWNER_GITHUB_LOGIN");
  if (!("routes" in config) && JSON.stringify(merged.routes) !== JSON.stringify(routes)) problems.push("a copy's routes can't be added after the name");
  const kvs = Array.isArray(merged.kv_namespaces) ? merged.kv_namespaces.map(objectOf) : [];
  for (const binding of bindings) {
    if (kvs.find((kv) => kv.binding === binding)?.id !== id) problems.push(`the KV binding ${binding} is not on one line as \`{ "binding": "${binding}" }\``);
  }
  if (problems.length) return `wrangler.jsonc's format changed: ${problems.join("; ")}.`;
  // Nothing but those values changed.
  const back = structuredClone(merged);
  back.name = config.name;
  const backVars = objectOf(back.vars);
  backVars.OWNER_GITHUB_LOGIN = objectOf(config.vars).OWNER_GITHUB_LOGIN;
  delete backVars.SENTINEL_VAR;
  if (!("routes" in config)) delete back.routes;
  if (Array.isArray(back.kv_namespaces)) {
    back.kv_namespaces = back.kv_namespaces.map((kv) => {
      const { id: _id, ...rest } = objectOf(kv);
      return rest;
    });
  }
  return JSON.stringify(back) === JSON.stringify(config) ? null : "Merging a copy's values into wrangler.jsonc changes other settings too.";
}
