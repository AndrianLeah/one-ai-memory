/** The session, and the server's own version and updates: they work even when GitHub refuses the memory's token. */

import { HttpError } from "../errors.ts";
import { ownerAuthor } from "../github.ts";
import { text } from "../http.ts";
import { endSession, renewSession } from "../session.ts";
import { runUpdate } from "../update/run.ts";
import { versionStatus } from "../update/status.ts";
import type { Handlers, WebRequest } from "./request.ts";

const version = (web: WebRequest, force: boolean) =>
  versionStatus(web.env.OAUTH_KV, web.rt, web.lang, web.fetch, {
    force,
    terminal: web.env.INSTALL_SOURCE?.trim() === "terminal",
    hostname: web.url.hostname,
  });

export const accountRoutes = {
  /** The first request of every page: the one that renews the session, before anything slow. */
  "GET /api/session": async (web) => {
    const { rt, session, memory } = web;
    const renewed = await renewSession(web.env, { id: web.sessionId, session });
    if (renewed) web.headers.append("Set-Cookie", renewed);
    return {
      login: session.login,
      githubId: session.githubId,
      repo: rt.repo!,
      branch: rt.branch,
      mcpUrl: `${rt.baseUrl}/mcp`,
      // The app must load even when GitHub refuses the token: English then.
      memoryLang: await memory.layout().then(
        ({ lang }) => lang,
        () => "en" as const,
      ),
      mode: rt.mode,
    };
  },

  "POST /api/logout": async (web) => {
    web.headers.append("Set-Cookie", await endSession(web.env, web.sessionId));
    return { ok: true };
  },

  "GET /api/version": (web) => version(web, false),
  "POST /api/version/check": (web) => version(web, true),

  "POST /api/update": async (web) => {
    const { version: target } = await web.body();
    const { installation } = web.rt;
    if (!installation) throw new HttpError(409, "updateNotLinked");
    return runUpdate({ kv: web.env.OAUTH_KV, installation, fetch: web.fetch, author: ownerAuthor(web.session), login: web.session.login }, text(target));
  },
} satisfies Partial<Handlers>;
