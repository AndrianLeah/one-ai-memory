/**
 * The memory as one request uses it: the repository, the owner's settings, the layout and the search
 * index. Each is loaded when first asked for and kept for the request, so signing out or renaming a
 * connection works even while GitHub refuses a token.
 */

import type { Runtime } from "./config.ts";
import type { Env } from "./env.ts";
import type { GithubFetch } from "./github.ts";
import type { MemoryKV } from "./kv.ts";
import type { Semantic, SemanticDeps } from "./semantic/engine.ts";
import { refreshAfter } from "./semantic/refresh.ts";
import { loadSettings, type LoadedSettings } from "./settings.ts";
import { GitHubStore } from "./store.ts";
import { layoutOf, type MemoryLayout } from "./vocabulary.ts";

/** What the Worker's entry gives every handler; tests and the local demo pass their own. */
export interface ServerOptions {
  /** GitHub: tests and the demo pass an in-memory one. */
  fetch?: GithubFetch;
  /** The configuration, when the caller already read it: once for each request. */
  runtime?: Runtime;
  /** Keeps background work (the usage record, the search index) alive after the response. */
  waitUntil?: (work: Promise<unknown>) => void;
  /** Search by meaning, when the Worker has Workers AI. */
  semantic?: SemanticDeps;
}

export interface OpenMemory {
  store: () => Promise<GitHubStore>;
  settings: () => Promise<LoadedSettings>;
  /** The memory's language and where it keeps its special files. */
  layout: () => Promise<MemoryLayout>;
  /** Search by meaning, when the Worker has Workers AI and the owner left it on. */
  semantic: () => Promise<Semantic | null>;
  /** Whether this request wrote to the memory. */
  changed: () => boolean;
  /** After the answer: the search index follows what the request read or changed. Never fails: the answer is already made. */
  follow: () => Promise<void>;
}

/** The first call does the work, the others get its result. */
function once<T>(work: () => Promise<T>): () => Promise<T> {
  let result: Promise<T> | undefined;
  return () => (result ??= work());
}

export function openMemory(env: { OAUTH_KV: MemoryKV } & Pick<Env, "PROTECTED_PATHS">, rt: Runtime, options: ServerOptions): OpenMemory {
  let opened: GitHubStore | undefined;
  let changed = false;
  const store = once(async () => {
    opened = new GitHubStore({
      repo: rt.repo!,
      branch: rt.branch,
      token: await rt.githubToken(),
      cache: env.OAUTH_KV,
      fetch: options.fetch,
      access: rt.access.kind,
      onChange: () => {
        changed = true;
      },
    });
    return opened;
  });
  const settings = once(() => loadSettings(env.OAUTH_KV, env.PROTECTED_PATHS));
  const layout = once(async () => {
    const stored = rt.installation?.lang;
    return layoutOf(stored, stored ? [] : Object.keys((await (await store()).snapshot()).files));
  });
  const semantic = once(async () =>
    options.semantic && (await settings()).semanticSearch ? { ...options.semantic, kv: env.OAUTH_KV } : null,
  );
  return {
    store,
    settings,
    layout,
    semantic,
    changed: () => changed,
    follow: async () => {
      const used = opened;
      if (!used || !(changed || used.used)) return;
      try {
        const index = await semantic();
        if (index) await after(refreshAfter(index, () => used.snapshot()), options);
      } catch (error) {
        console.warn("Could not look after the search index", error);
      }
    },
  };
}

/** Work that may outlive the answer: handed to the Worker when it can keep it alive, else awaited. */
export async function after(work: Promise<unknown>, { waitUntil }: Pick<ServerOptions, "waitUntil">): Promise<void> {
  if (waitUntil) waitUntil(work);
  else await work;
}
