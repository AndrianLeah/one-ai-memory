/**
 * What the web interface shows about versions.
 *
 *   GET  /api/version          the state below
 *   POST /api/version/check    the same, after asking GitHub Pages again (at most once a minute per isolate)
 */

import type { VersionStatus } from "../api-types.ts";
import type { Lang, Runtime } from "../config.ts";
import type { GithubFetch } from "../github.ts";
import type { AppKV } from "../kv.ts";
import { compareVersions } from "../release-format.ts";
import { VERSION } from "../version.ts";
import { checkForUpdates } from "./check.ts";
import { readPending } from "./pending.ts";

/** Where this server is, as far as updates care: how it was installed and the address it answers at. */
export interface UpdateContext {
  /** Deployed by `npm run setup` or `npm run update` (INSTALL_SOURCE "terminal"): there is no copy to link. */
  terminal?: boolean;
  /** The request's hostname: on workers.dev, its first label is the Worker's name. */
  hostname?: string;
}

/** The Worker's name: the first label of its workers.dev address, else the one in the linked copy's wrangler.jsonc. */
export function workerName(rt: Pick<Runtime, "installation">, hostname: string | undefined): string | null {
  const host = hostname?.toLowerCase() ?? "";
  const label = host.endsWith(".workers.dev") ? host.split(".")[0]! : "";
  const name = /^[a-z0-9][a-z0-9-]{0,62}$/.test(label) ? label : (rt.installation?.codeWorker ?? "");
  return /^[A-Za-z0-9][A-Za-z0-9_-]{0,62}$/.test(name) ? name : null;
}

function updateMode(rt: Pick<Runtime, "mode" | "installation">, context: UpdateContext = {}): VersionStatus["updates"] {
  const inst = rt.installation;
  const worker = workerName(rt, context.hostname);
  if (rt.mode === "wizard" && inst?.app && inst.codeRepo) return { mode: "app", repo: inst.codeRepo, enableUrl: null, worker };
  if (rt.mode === "manual" || !inst?.app || context.terminal) return { mode: "terminal", repo: null, enableUrl: null, worker };
  return {
    mode: "enable",
    repo: null,
    enableUrl: inst.installationId ? `https://github.com/settings/installations/${inst.installationId}` : null,
    worker,
  };
}

export async function versionStatus(
  kv: AppKV,
  rt: Pick<Runtime, "mode" | "installation">,
  uiLang: Lang,
  fetchImpl: GithubFetch,
  options: { force?: boolean; current?: string } & UpdateContext = {},
): Promise<VersionStatus> {
  const current = options.current ?? VERSION;
  const lang: Lang = uiLang === "it" ? "it" : "en"; // release notes are written in Italian and English
  const check = await checkForUpdates(kv, fetchImpl, { force: options.force, current });
  const newer = (check.manifest?.releases ?? []).filter((r) => compareVersions(r.version, current) > 0);
  // A list published moments before this version reached GitHub Pages may not name it yet.
  const listed = check.manifest?.latest ?? null;
  return {
    current,
    latest: listed && compareVersions(listed, current) < 0 ? current : listed,
    behind: newer.length > 0,
    releases: newer.map((r) => ({
      version: r.version,
      date: r.date,
      url: r.url,
      notes: r.notes[lang].length ? r.notes[lang] : r.notes.en,
      security: r.security,
      manual: r.manual ? r.manual[lang].trim() || r.manual.en : null,
    })),
    security: newer.some((r) => r.security),
    checkedAt: check.checkedAt,
    checkFailed: check.failed,
    updates: updateMode(rt, options),
    pending: await readPending(kv, current),
  };
}
