/** The tools that only read: every connection has them. */

import { viaOf } from "../commits.ts";
import { normalizePrefix } from "../guard.ts";
import { searchMemory } from "../semantic/search.ts";
import type { CommitInfo } from "../store.ts";
import { splitLines } from "../text.ts";
import { memoryContextText } from "./context.ts";
import { SCHEMAS } from "./schemas.ts";
import { run, short, type Toolbox } from "./toolbox.ts";

const READ_ONLY = { readOnlyHint: true, openWorldHint: false };

export function registerReadTools({ server, store, session, visible, pathOf, notFound }: Toolbox): void {
  const { projects } = session.layout;

  server.registerTool(
    "memory_context",
    {
      title: "Load the shared memory",
      description:
        "Call this first, at the start of any conversation where the user's background, rules, preferences or projects could matter, and before saving anything. Returns the rules for using this shared memory (the same for every AI assistant), the user's global rules and profile (context.md), and the index of every memory file. To resume work on a project, name it: its note and the lessons that mention it come along." +
        ` For example "String Tuner" or "${projects}string-tuner.md".`,
      inputSchema: SCHEMAS.context,
      annotations: READ_ONLY,
    },
    ({ project }) => run(() => memoryContextText(store, session, project)),
  );

  server.registerTool(
    "memory_search",
    {
      title: "Search the shared memory",
      description:
        "Search across all memory files by keyword (ignores case and accents) and, when it is on, by meaning: it then also finds notes written with other words or in another language. Returns the best-matching files with a snippet. Use it before answering questions about the user's past work, and before creating a new file." +
        ` To search one folder only, name it, e.g. "${projects.replace(/\/$/, "")}".`,
      inputSchema: SCHEMAS.search,
      annotations: READ_ONLY,
    },
    ({ query, folder, limit }) =>
      run(async () => {
        const { files } = await store.snapshot();
        const prefix = normalizePrefix(folder);
        const { hits } = await searchMemory(session.semantic, files, query, { visible: (p) => visible(p) && p.startsWith(prefix), limit: limit ?? 10 });
        if (hits.length === 0) return `No matches for "${query}". Try other words, or memory_context for the index.`;
        return hits.map((h, i) => `${i + 1}. ${h.path} (score ${h.score}${h.byMeaning ? ", by meaning" : ""})\n   ${h.snippet}`).join("\n");
      }),
  );

  server.registerTool(
    "memory_read",
    {
      title: "Read a memory file",
      description: "Returns a memory file's full content and its version (needed to change or delete it).",
      inputSchema: SCHEMAS.read,
      annotations: READ_ONLY,
    },
    ({ path }) =>
      run(async () => {
        const normalized = await pathOf(path);
        const file = visible(normalized) ? await store.read(normalized) : undefined;
        if (!file) return notFound(normalized);
        return `path: ${normalized}\nversion: ${file.version}\n---\n${file.content}`;
      }),
  );

  server.registerTool(
    "memory_history",
    {
      title: "Recent changes",
      description: "Lists recent changes to the whole memory or to one file: when, why, and which assistant made them.",
      inputSchema: SCHEMAS.history,
      annotations: READ_ONLY,
    },
    ({ path, limit }) =>
      run(async () => {
        const normalized = path ? await pathOf(path) : undefined;
        if (normalized && !visible(normalized)) return notFound(normalized);
        const commits = normalized || !session.folders ? await store.history(normalized, limit ?? 10) : await scopedHistory(limit ?? 10);
        if (commits.length === 0) return normalized ? `No changes recorded for "${normalized}".` : "No changes yet.";
        return commits
          .map((c) => {
            const when = c.date ? c.date.replace("T", " ").replace(/:\d\dZ$/, " UTC") : "";
            return `- ${when} · ${splitLines(c.message)[0]} · ${viaOf(c)} (${short(c.sha)})`;
          })
          .join("\n");
      }),
  );

  /** The whole memory's history, for a connection that sees only some folders: theirs, merged. */
  const scopedHistory = async (limit: number): Promise<CommitInfo[]> => {
    const { files } = await store.snapshot();
    const roots = Object.keys(files).filter((p) => !p.includes("/") && visible(p));
    const places = [...(session.folders ?? []).filter(Boolean).map((f) => f.replace(/\/$/, "")), ...roots].slice(0, 10);
    const lists = await Promise.all(places.map((place) => store.history(place, limit)));
    const seen = new Set<string>();
    return lists
      .flat()
      .filter((c) => !seen.has(c.sha) && seen.add(c.sha))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, limit);
  };
}
