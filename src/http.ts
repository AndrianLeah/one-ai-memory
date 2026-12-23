/** Requests and answers: JSON, cookies, the same-origin check, and what an error looks like to the browser. */

import type { Runtime } from "./config.ts";
import { forOwner, GithubAccessError, HttpError, MemoryError, SignInError } from "./errors.ts";
import { htmlHeaders, messagePage } from "./html.ts";
import { t } from "./i18n.ts";
import type { Lang } from "./layouts.ts";

export function json(body: unknown, status = 200, headers = new Headers()): Response {
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(JSON.stringify(body), { status, headers });
}

/** A page the server writes itself (src/html.ts). */
export const page = (html: string, status = 200, headers?: Headers): Response => new Response(html, { status, headers: htmlHeaders(headers) });

/** Sends the browser to another address, with the cookies already in `headers`. */
export function redirect(location: string, headers = new Headers()): Response {
  headers.set("Location", location);
  headers.set("Cache-Control", "no-store");
  return new Response(null, { status: 302, headers });
}

/** An error's text in a language, with what it names filled in. */
export function sayError({ key, extra }: HttpError, lang: Lang): string {
  return t(lang, key, Object.fromEntries(Object.entries(extra).filter((entry): entry is [string, string] => typeof entry[1] === "string")));
}

/** Any error as JSON in the person's language, for the interface's own requests. */
function errorResponse(error: unknown, lang: Lang): Response {
  if (error instanceof GithubAccessError) console.warn("GitHub refused the app's access", error.message);
  const known = forOwner(error);
  if (known) return json({ error: sayError(known, lang), code: known.key, ...known.extra }, known.status);
  if (error instanceof MemoryError) return json({ error: error.message }, 400);
  console.error("Web request failed", error);
  return json({ error: t(lang, "unexpected") }, 500);
}

/** Any error as a page, for the addresses a browser opens: the consent, the sign-in. */
export function errorPage(error: unknown, lang: Lang): Response {
  const known = forOwner(error);
  if (!known) console.error("Page failed", error);
  const title = t(lang, error instanceof SignInError ? "signInFailed" : "unavailable");
  return page(messagePage(lang, title, known ? sayError(known, lang) : t(lang, "unexpected")), known?.status ?? 500);
}

/** Any error as the one who asked reads it: the interface on /api/…, or a person's browser. */
export const failure = (request: Request, error: unknown, lang: Lang): Response =>
  (new URL(request.url).pathname.startsWith("/api/") ? errorResponse : errorPage)(error, lang);

// ---- cookies ------------------------------------------------------------------

export const cookie = (name: string, value: string, maxAge: number, sameSite: "Strict" | "Lax"): string =>
  `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=${sameSite}`;

export function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("Cookie") ?? "").split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
  return null;
}

// ---- what a request carries ----------------------------------------------------

/** Writes must come from this app: no other site can make the browser send them. */
export function assertSameOrigin(request: Request, rt: Pick<Runtime, "baseUrl">): void {
  if (request.method === "GET" || request.method === "HEAD") return;
  const site = request.headers.get("Sec-Fetch-Site");
  const allowed = site ? site === "same-origin" : request.headers.get("Origin") === new URL(rt.baseUrl).origin;
  if (!allowed) throw new HttpError(403, "crossSite");
}

const isJson = (request: Request) => (request.headers.get("Content-Type") ?? "").startsWith("application/json");

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  if (!isJson(request)) throw new HttpError(415, "badFormat");
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new HttpError(400, "badRequest");
  return body as Record<string, unknown>;
}

/** The JSON body when there is one: some requests of the wizard send none. */
export const optionalJson = async (request: Request): Promise<Record<string, unknown>> => (isJson(request) ? readJson(request) : {});

/** A field of a request as text; "" when it is anything else. */
export const text = (value: unknown): string => (typeof value === "string" ? value : "");

/** A whole number from the query string, within its limits; anything else is the fallback. */
export function numberIn(query: URLSearchParams, name: string, { min, max, fallback }: { min: number; max: number; fallback: number }): number {
  const value = Number(query.get(name) ?? Number.NaN);
  return Number.isInteger(value) ? Math.min(Math.max(value, min), max) : fallback;
}
