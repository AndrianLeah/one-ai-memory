/**
 * The request to the server: the only place that calls fetch(). Its answers have the types of
 * src/api-types.ts, so a field renamed on the server is a type error in the page that reads it.
 */

import type { Api, SetupApi } from "../../../src/api-types.ts";

export type Routes = Api & SetupApi;
export type Route = keyof Routes;
export type GetRoute = Extract<Route, `GET ${string}`>;

/**
 * What can make an answer old. A new route has to say.
 * - "memory": a change to the notes, or to the owner's settings on them, made here or by an assistant.
 * - "assistants": only what other assistants do.
 * - "nothing": not looked at again just because the window gets the focus back.
 */
const CHANGED_BY: Record<GetRoute, "memory" | "assistants" | "nothing"> = {
  "GET /api/setup": "nothing",
  "GET /api/session": "nothing",
  "GET /api/version": "nothing",
  "GET /api/connections": "assistants",
  "GET /api/connections/preview": "memory",
  "GET /api/settings": "memory", // the last change, and the notes saved despite the warning
  "GET /api/semantic": "memory",
  "GET /api/memory": "memory",
  "GET /api/file": "memory",
  "GET /api/links": "memory",
  "GET /api/today": "memory",
  "GET /api/search": "memory",
  "GET /api/history": "memory",
  "GET /api/activity": "memory",
  "GET /api/commit": "nothing", // a commit never changes
  "GET /api/proposals": "memory",
};
export const MEMORY_ROUTES = (Object.keys(CHANGED_BY) as GetRoute[]).filter((route) => CHANGED_BY[route] === "memory");
/** Whether coming back to the window is a reason to look at the answer again. */
export const changesElsewhere = (route: GetRoute): boolean => CHANGED_BY[route] !== "nothing";

/** What goes after the "?" of the address; what is undefined is left out. */
export type Query = Record<string, string | number | undefined>;

export class ApiError extends Error {
  override name = "ApiError";
  /** The HTTP status, or 0 when there was no answer at all. */
  readonly status: number;
  readonly data: Record<string, unknown>;
  constructor(status: number, message: string, data: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.data = data;
  }
  get signedOut(): boolean {
    return this.status === 401;
  }
  /** Something changed since the page read it. */
  get conflict(): boolean {
    return this.data.conflict === true;
  }
  get sensitive(): string | null {
    return typeof this.data.sensitive === "string" ? this.data.sensitive : null;
  }
}

/** A route with its query: "GET /api/file?path=context.md". */
export function addressOf(route: Route, query: Query = {}): string {
  const given = Object.entries(query).filter(([, value]) => value !== undefined);
  return given.length ? `${route}?${new URLSearchParams(given.map(([name, value]) => [name, String(value)]))}` : route;
}

export interface Options {
  query?: Query;
  body?: unknown;
  signal?: AbortSignal;
}

/** Sends a request by its address and gives the answer as it came. */
export type Send = (address: string, options?: Omit<Options, "query">) => Promise<unknown>;
/** Sends a request by its route; the answer has the route's type. */
export type Request = <R extends Route>(route: R, options?: Options) => Promise<Routes[R]>;

interface ClientOptions {
  fetch: typeof fetch;
  /** The language the server's messages come in. */
  lang: () => string;
  /** What to say when there is no answer (offline, server unreachable), and when an error comes without words. */
  offline: () => string;
  unexplained: (status: number) => string;
  /** Hears of every request that failed, before the page that made it. */
  failed: (error: ApiError) => void;
}

export function createClient({ fetch, lang, offline, unexplained, failed }: ClientOptions): { send: Send; request: Request } {
  const fail = (error: ApiError): never => {
    failed(error);
    throw error;
  };

  const send: Send = async (address, { body, signal } = {}) => {
    const [method, url] = address.split(" ") as [string, string];
    const headers = { "X-OAM-Lang": lang() };
    let response: Response;
    try {
      response = await fetch(url, {
        method,
        credentials: "same-origin",
        headers: body === undefined ? headers : { "Content-Type": "application/json", ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
      });
    } catch (error) {
      if ((error as Error).name === "AbortError") throw error;
      // The browser's own words ("Failed to fetch") mean nothing to the owner.
      return fail(new ApiError(0, offline(), {}));
    }
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) return fail(new ApiError(response.status, typeof data.error === "string" ? data.error : unexplained(response.status), data));
    return data;
  };

  return {
    send,
    request: (route, { query, ...options } = {}) => send(addressOf(route, query), options) as Promise<never>,
  };
}
