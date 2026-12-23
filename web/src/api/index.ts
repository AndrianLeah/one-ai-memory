/**
 * What the pages use to read from the server and to change it: useApi, useMutation, and
 * memoryChanged() after a write. The request itself is in client.ts, the cache in cache.ts.
 */

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { VersionStatus } from "../../../src/api-types.ts";
import { getLang, t } from "../i18n/index.ts";
import { toast } from "../toast.ts";
import { createCache, keepFresh } from "./cache.ts";
import { type ApiError, addressOf, createClient, type GetRoute, MEMORY_ROUTES, type Query, type Routes } from "./client.ts";
import { createRunner } from "./mutation.ts";

export type * from "../../../src/api-types.ts";
export { ApiError, type GetRoute, type Query, type Route, type Routes } from "./client.ts";

const { send, request } = createClient({
  fetch: (url, init) => fetch(url, init),
  lang: getLang,
  offline: () => t("app.error.offline"),
  unexplained: (status) => t("app.error.status", { status }),
  failed: (error) => {
    if (error.signedOut) signedOut();
    // Something changed since the page read it: the page looks at the memory again.
    if (error.conflict) memoryChanged();
  },
});
export { request };

const cache = createCache({ load: send });

/** Puts a fresh answer in the cache, for a POST that returns what the GET would. */
export function setCached<R extends GetRoute>(route: R, data: Routes[R]): void {
  cache.set(route, data);
}

/** Shows at once what a write said, in an answer the pages already have; memoryChanged() then has it read again. */
export function changeCached<R extends GetRoute>(route: R, query: Query | undefined, update: (data: Routes[R]) => Routes[R]): void {
  cache.change(addressOf(route, query), (data) => update(data as Routes[R]));
}

/** Marks answers as old, whatever their query: those on screen load again now, the others when a page needs them. */
export function invalidate(...routes: GetRoute[]): void {
  if (routes.length) cache.invalidate(...routes);
}

/** After any change to the notes or to the settings: everything made from them is old. */
export function memoryChanged(): void {
  invalidate(...MEMORY_ROUTES);
}

export interface Resource<T> {
  data: T | undefined;
  /** Why there is no data. With data on screen, a later look that fails says nothing. */
  error: ApiError | Error | undefined;
  loading: boolean;
  /** Asks again now; resolves once the answer is in. */
  reload: () => Promise<void>;
}

/**
 * Reads a route through the cache; `null` skips the request. What failed, or is older than half a minute,
 * is asked again when the component appears and, for what can change elsewhere, when the window gets the focus back.
 */
export function useApi<R extends GetRoute>(route: R | null, query?: Query): Resource<Routes[R]> {
  const key = route && addressOf(route, query);
  useSyncExternalStore(cache.subscribe, cache.version, cache.version);
  // At every render: what was never loaded, or something marked as old.
  useEffect(() => {
    if (key) cache.ensure(key);
  });
  useEffect(() => {
    if (route && key) return keepFresh(cache, route, key, window);
  }, [route, key]);
  const reload = useCallback(() => (key ? cache.reload(key) : Promise.resolve()), [key]);
  return { ...(cache.read(key ?? "") as { data: Routes[R] | undefined; error: Error | undefined; loading: boolean }), reload };
}

const sayError = (error: Error) => toast(error.message, "danger");

/**
 * A change asked of the server: `run` sends it (a second press meanwhile is dropped) and says whether it was
 * done, `busy` is for the button. An error becomes a toast, unless `failed` says it elsewhere. `changes` names
 * what is old afterwards: "memory" for a change to the notes, or the routes. `done` runs last, when it worked.
 *
 *   const rename = useMutation((label: string) => request("POST /api/connections/rename", { body: { id, label } }), {
 *     changes: ["GET /api/connections"],
 *     done: onClose,
 *   });
 */
export function useMutation<R, A extends unknown[] = []>(
  action: (...args: A) => Promise<R | null>,
  { changes = [], done, failed = sayError }: { changes?: "memory" | readonly GetRoute[]; done?: (result: R, ...args: A) => void; failed?: (error: Error) => void } = {},
): { run: (...args: A) => Promise<boolean>; busy: boolean } {
  const [runOnce] = useState(createRunner);
  const [busy, setBusy] = useState(false);
  const run = (...args: A) =>
    runOnce(() => action(...args), {
      busy: setBusy,
      failed,
      done: (result: R) => {
        if (changes === "memory") memoryChanged();
        else invalidate(...changes);
        done?.(result, ...args);
      },
    });
  return { run, busy };
}

// ---- signed out ---------------------------------------------------------------------

let onSignedOut: (() => void) | undefined;

export function whenSignedOut(callback: () => void): void {
  onSignedOut = callback;
}

/** Stops every request (no retry loop on 401) and shows the sign-in page. */
function signedOut(): void {
  cache.stop();
  onSignedOut?.();
}

// ---- the version ----------------------------------------------------------------------

/** Looks for a new version now (the server allows it once a minute). */
export async function checkVersion(): Promise<VersionStatus> {
  const data = await request("POST /api/version/check");
  setCached("GET /api/version", data);
  return data;
}

/** The version as the server sees it now, whatever is in the cache. */
export async function refreshVersion(): Promise<VersionStatus> {
  const data = await request("GET /api/version");
  setCached("GET /api/version", data);
  return data;
}
