/**
 * The web interface's server side: the sign-in (src/session.ts) and /api/*, the JSON API the app in
 * web/ calls. Its routes and answers are declared in src/api-types.ts; each area has a file here.
 *
 * Every write must come from this origin. The owner writes as themself and may change protected
 * files: protection only applies to assistants.
 */

import type { Route } from "../api-types.ts";
import { loadRuntime } from "../config.ts";
import type { WebEnv } from "../env.ts";
import { assertSameOrigin, failure, json } from "../http.ts";
import { globalFetch } from "../github.ts";
import { pickLang, t } from "../i18n.ts";
import type { ServerOptions } from "../open-memory.ts";
import { finishLogin, isWebState, readSession, startLogin } from "../session.ts";
import { accountRoutes } from "./account.ts";
import { connectionRoutes } from "./connections.ts";
import { historyRoutes } from "./history.ts";
import { noteRoutes } from "./notes.ts";
import { overviewRoutes } from "./overview.ts";
import { proposalRoutes } from "./proposals.ts";
import { type Handlers, WebRequest } from "./request.ts";
import { settingsRoutes } from "./settings.ts";

const ROUTES: Handlers = {
  ...accountRoutes,
  ...connectionRoutes,
  ...historyRoutes,
  ...noteRoutes,
  ...overviewRoutes,
  ...proposalRoutes,
  ...settingsRoutes,
};
const isRoute = (name: string): name is Route => Object.hasOwn(ROUTES, name);

/**
 * Requests this module answers. Both sign-ins come back to /callback, because a GitHub app may accept
 * only its exact callback URL: the web interface's is told apart by its state, so it still lands here
 * when the login cookie has expired (and then says so).
 */
export function isWebRoute(request: Request): boolean {
  const { pathname, searchParams } = new URL(request.url);
  if (pathname === "/login" || pathname.startsWith("/api/")) return true;
  return pathname === "/callback" && isWebState(searchParams.get("state"));
}

export async function handleWeb(request: Request, env: WebEnv, options: ServerOptions = {}): Promise<Response> {
  const { pathname } = new URL(request.url);
  const lang = pickLang(request);
  try {
    const rt = options.runtime ?? (await loadRuntime(env, request.url, { fetch: options.fetch }));
    if (pathname === "/login" && request.method === "GET") return await startLogin(env, rt, lang);
    if (pathname === "/callback" && request.method === "GET") return await finishLogin(request, env, rt, options.fetch ?? globalFetch);
    if (!pathname.startsWith("/api/")) return json({ error: t(lang, "notFound") }, 404);

    assertSameOrigin(request, rt);
    const open = await readSession(request, env, rt.allowedUserId);
    if (!open) return json({ error: t(lang, "signIn"), signedOut: true, setup: !rt.ready }, 401);
    if (!rt.ready) return json({ error: t(lang, "notReady"), setup: true }, 503);
    const route = `${request.method} ${pathname}`;
    if (!isRoute(route)) return json({ error: t(lang, "notFound") }, 404);

    const web = new WebRequest(request, env, rt, lang, open, options);
    try {
      return json(await ROUTES[route](web), 200, web.headers);
    } finally {
      await web.memory.follow();
    }
  } catch (error) {
    return failure(request, error, lang);
  }
}
