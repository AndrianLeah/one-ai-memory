/**
 * The rules of CONTRIBUTING.md that a type can't enforce, read from the sources:
 * each one stands for a class of bugs that was fixed everywhere once.
 */

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { LAYOUTS } from "../src/layouts.ts";
import { splitLines } from "../src/text.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

interface Source {
  file: string;
  lines: string[];
}

function sources(...folders: string[]): Source[] {
  return folders.flatMap((folder) =>
    readdirSync(`${ROOT}/${folder}`, { recursive: true, encoding: "utf8" })
      .map((name) => `${folder}/${name.replaceAll("\\", "/")}`)
      .filter((file) => /\.tsx?$/.test(file) && !file.endsWith(".d.ts"))
      .map((file) => ({ file, lines: splitLines(readFileSync(`${ROOT}/${file}`, "utf8")) })),
  );
}

/** "file:line  code" of every line that matches, comments left out. */
function found(where: Source[], pattern: RegExp, except: readonly string[] = []): string[] {
  return where
    .filter(({ file }) => !except.some((path) => (path.endsWith("/") ? file.startsWith(path) : file === path)))
    .flatMap(({ file, lines }) =>
      lines.flatMap((line, i) => (!/^\s*(\/\/|\/?\*)/.test(line) && pattern.test(line.replace(/\s\/\/ .*$/, "")) ? [`${file}:${i + 1}  ${line.trim()}`] : [])),
    );
}

const server = sources("src");
const everything = [...server, ...sources("web/src", "scripts")];

describe("the project's rules", () => {
  it("splits a note into lines with splitLines, which knows both line endings", () => {
    assert.deepEqual(found([...server, ...sources("web/src")], /\.split\((["'`])\\n\1\)|\.split\(\/\\r/, ["src/text.ts"]), []);
  });

  it("keeps the memory's words in src/layouts.ts, for every language", () => {
    const words = Object.values(LAYOUTS).flatMap(({ proposals, lessons, projects, journal, archive, projectTemplate, headings, labels, problem }) => [
      proposals, lessons, projects, journal, archive, projectTemplate, problem, ...Object.values(headings), ...Object.values(labels),
    ]);
    // Longer than a word any sentence of the code could hold ("When", "Why").
    const own = [...new Set(words)].filter((word) => /[/.]/.test(word) || word.length > 7).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const quoted = new RegExp(`["'\`](?:## )?(?:${own.join("|")})["'\`]`);
    assert.deepEqual(found(server, quoted, ["src/layouts.ts", "src/memory/", "src/messages/"]), []);
  });

  it("reads a request or an answer once, and never copies it", () => {
    assert.deepEqual(found([...everything, ...sources("test")], /\.(clone|tee)\(\)/), []);
  });

  it("calls GitHub's API through src/github.ts", () => {
    assert.deepEqual(found(everything, /api\.github\.com/, ["src/github.ts"]), []);
  });

  it("reads and writes KV through src/kv.ts, except for caches that can be rebuilt", () => {
    const caches = [
      "src/kv.ts",
      "src/config.ts", // the GitHub App's token, asked for again when missing
      "src/store.ts", // the memory's last snapshot and changes, both in git
      "src/semantic/stored-index.ts", // built from the notes
      "src/update/check.ts", // docs/version.json
      "src/update/pending.ts", // gone by itself after a day
    ];
    assert.deepEqual(found(server, /\b(?:kv|\w*KV|#cache)\??\.(?:get|put)\(/, caches), []);
  });

  it("has no way around the types, but where two libraries' types don't meet", () => {
    const known = [
      "src/index.ts", // what the OAuth library adds to the context
      "src/semantic/engine.ts", // a WebAssembly module's exports
      "web/src/note-tree.ts", // our own nodes in a Markdown tree
    ];
    assert.deepEqual(found(everything, /\bas any\b|[:<] ?any\b(?!\w)(?=[\[\],;)>= ])/), []);
    // Written in a comment, which found() leaves out.
    assert.deepEqual(everything.filter(({ lines }) => lines.some((line) => /@ts-(?:ignore|expect-error|nocheck)/.test(line))).map(({ file }) => file), []);
    assert.deepEqual(found(everything, /\bas unknown as\b/, known), []);
  });

  it("shares with the interface only modules that run anywhere", () => {
    const shared = ["api-types", "layouts", "links", "release-format", "sections", "text", "vocabulary"].map((name) => `src/${name}.ts`);
    const used = imports(sources("web/src")).filter(([, to]) => to.startsWith("src/"));
    const theirs = imports(server.filter(({ file }) => shared.includes(file)));
    assert.deepEqual([...used, ...theirs].filter(([, to]) => !shared.includes(to)), []);
  });

  it("names only files that exist, in the documents and in the comments", () => {
    const named = /(?<![\w/.-])(?:src|web|scripts|test|plugins|design)\/[\w./-]*\w\.(?:tsx?|mjs|css|json|jsonc|md|wasm|html)\b/g;
    const documents = ["CONTRIBUTING.md", "TECHNICAL.md", "README.md", "wrangler.jsonc"].map((file) => ({ file, lines: splitLines(readFileSync(`${ROOT}/${file}`, "utf8")) }));
    const missing = [...documents, ...everything].flatMap(({ file, lines }) =>
      lines.flatMap((line, i) => (/^\s*(\/\/|\/?\*)|\s\/\/ /.test(line) || documents.some((document) => document.file === file) ? (line.match(named) ?? []) : [])
        // nl: CONTRIBUTING's example of a language to add.
        .filter((path) => !path.endsWith("/nl.ts") && !existsSync(`${ROOT}/${path}`))
        .map((path) => `${file}:${i + 1}  ${path}`)),
    );
    assert.deepEqual(missing, []);
  });

  it("has no modules that import each other", () => {
    for (const where of [server, sources("web/src"), sources("scripts")]) assert.deepEqual(cycles(imports(where)), []);
  });
});

/** Which file imports which, `import type` included: a cycle of types is a module that should be two. */
function imports(where: Source[]): Array<[from: string, to: string]> {
  return where.flatMap(({ file, lines }) =>
    [...lines.join("\n").matchAll(/^(?:import|export)\b[^;"]*?from "(\.[^"]+)";/gm)].map((match): [string, string] => [
      file,
      posix.normalize(posix.join(posix.dirname(file), match[1]!)),
    ]),
  );
}

function cycles(edges: Array<[string, string]>): string[] {
  const next = new Map<string, string[]>();
  for (const [from, to] of edges) next.set(from, [...(next.get(from) ?? []), to]);
  const done = new Set<string>();
  const loops: string[] = [];
  const visit = (file: string, path: string[]) => {
    if (path.includes(file)) return void loops.push([...path.slice(path.indexOf(file)), file].join(" → "));
    if (done.has(file)) return;
    for (const to of next.get(file) ?? []) visit(to, [...path, file]);
    done.add(file);
  };
  for (const file of next.keys()) visit(file, []);
  return loops;
}
