/** Settings: what the owner chose, how the server reaches GitHub, and the index of search by meaning. */

import type { SemanticStatus } from "../api-types.ts";
import { describeCommit } from "../commits.ts";
import { refreshIndex, semanticStatus, STEP_FILL } from "../semantic/refresh.ts";
import { deleteIndex } from "../semantic/stored-index.ts";
import { changedSettings, loadSettings, saveSettings } from "../settings.ts";
import type { Handlers, WebRequest } from "./request.ts";

/** GitHub's "2027-01-31 10:00:00 UTC" as an ISO date. */
function tokenExpiry(header: string | undefined): string | null {
  const time = Date.parse((header ?? "").trim().replace(/ UTC$/, "Z").replace(" ", "T"));
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

/** The index's state; with `fill`, after a step of filling it: Settings asks for one at a time while it is open. */
async function semanticState({ memory, env, options }: WebRequest, fill: boolean): Promise<SemanticStatus> {
  const [settings, semantic, store] = await Promise.all([memory.settings(), memory.semantic(), memory.store()]);
  const snapshot = await store.snapshot();
  let error: string | null = null;
  if (fill && semantic) {
    try {
      await refreshIndex(semantic, snapshot, STEP_FILL);
    } catch (failure) {
      console.warn("Could not fill the search index", failure);
      error = "failed";
    }
  }
  const status = await semanticStatus(env.OAUTH_KV, snapshot, { enabled: settings.semanticSearch, available: Boolean(options.semantic) });
  return { ...status, error };
}

export const settingsRoutes = {
  "GET /api/settings": async ({ memory, rt }) => {
    const [settings, store] = await Promise.all([memory.settings(), memory.store()]);
    const commits = (await store.history(undefined, 100)).map(describeCommit);
    return {
      ...settings,
      repo: store.repo,
      branch: store.branch,
      lastChange: commits[0] ?? null,
      access: rt.access,
      tokenExpiresAt: rt.access.kind === "token" ? tokenExpiry(store.tokenExpiration) : null,
      sensitiveExceptions: commits.filter((commit) => commit.sensitive),
    };
  },

  "PUT /api/settings": async (web) => {
    const kv = web.env.OAUTH_KV;
    const before = await loadSettings(kv, web.env.PROTECTED_PATHS);
    const notes = async () => Object.keys((await (await web.memory.store()).snapshot()).files);
    const settings = await changedSettings(await web.body(), before, notes);
    // Turned off: the vectors go, first, so that a failure leaves it on and can be tried again.
    // Turned back on, the index fills again from Settings.
    if (before.semanticSearch && !settings.semanticSearch) await deleteIndex(kv);
    await saveSettings(kv, settings);
    return settings;
  },

  "GET /api/semantic": (web) => semanticState(web, false),
  "POST /api/semantic/fill": (web) => semanticState(web, true),
} satisfies Partial<Handlers>;
