/** The owner's day (what waits for them, the projects, what needs care) and search. */

import { byteSize } from "../bytes.ts";
import { healthOf, projectsOf } from "../health.ts";
import { numberIn } from "../http.ts";
import { CONTEXT_FILE } from "../layouts.ts";
import { parseProposals } from "../proposals.ts";
import { queryTerms, titleOf } from "../search.ts";
import { searchMemory } from "../semantic/search.ts";
import { weightOf } from "../text.ts";
import { CONTEXT_LIMIT, INDEX_LIMIT, memoryContextText } from "../tools/context.ts";
import type { Handlers } from "./request.ts";

export const overviewRoutes = {
  "GET /api/today": async ({ memory, session }) => {
    const [store, settings, layout] = await Promise.all([memory.store(), memory.settings(), memory.layout()]);
    const { files } = await store.snapshot();
    const changes = await store.lastChanges();
    // What a connection with full access loads at the start of each chat: the memory's weight in a conversation.
    const context = await memoryContextText(store, {
      githubId: session.githubId,
      login: session.login,
      label: "AI",
      clientName: "",
      mode: "write",
      folders: null,
      settings,
      layout,
      semantic: null,
    });
    const proposals = files[layout.proposals];
    return {
      proposals: proposals ? (await parseProposals(proposals.content)).length : 0,
      projects: projectsOf(files, changes),
      contextBytes: byteSize(context),
      contextPercent: Math.round(((files[CONTEXT_FILE]?.content.length ?? 0) / CONTEXT_LIMIT) * 100),
      issues: healthOf(files, changes, { context: CONTEXT_LIMIT, index: INDEX_LIMIT, note: settings.noteSizeLimit }),
    };
  },

  /** As you type: keyword hits at once; "meaning=1" (after a pause) adds search by meaning. */
  "GET /api/search": async ({ memory, query }) => {
    const words = (query.get("q") ?? "").trim();
    const nothing = { mode: "keyword" as const, hits: [] };
    if (weightOf(words.replace(/[^\p{L}\p{N}]/gu, "")) < 2) return nothing;
    const semantic = query.get("meaning") === "1" ? await memory.semantic() : null;
    if (!semantic && !queryTerms(words).length) return nothing; // "a b": still being typed
    const store = await memory.store();
    const { files } = await store.snapshot();
    const { mode, hits } = await searchMemory(semantic, files, words, { limit: numberIn(query, "limit", { min: 1, max: 25, fallback: 12 }) });
    return { mode, hits: hits.map((hit) => ({ ...hit, title: titleOf(files[hit.path]!.content) || null })) };
  },
} satisfies Partial<Handlers>;
