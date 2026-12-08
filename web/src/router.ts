/** A tiny router over the History API: the app has six places, no need for more. */

import { type MouseEvent, useSyncExternalStore } from "react";

export type Route =
  | { page: "memory"; path: string | null }
  | { page: "proposals" }
  | { page: "activity" }
  | { page: "connections" }
  | { page: "connect" }
  | { page: "settings" };

const listeners = new Set<() => void>();
/** The address of the page on screen, without the hash: a blocked back button puts it back. */
let shown = location.pathname + location.search;
const notify = () => {
  shown = location.pathname + location.search;
  listeners.forEach((l) => l());
};

/** A page holding unsaved work: whether it has some, and how to ask the owner before leaving it. */
export interface LeaveGuard {
  dirty: () => boolean;
  /** Asks the owner; calls `leave` only if they choose to discard the work. */
  ask: (leave: () => void) => void;
}

let leaveGuard: LeaveGuard | null = null;

/** Registers the page's guard (one at a time); returns the function that removes it. */
export function guardLeaving(guard: LeaveGuard): () => void {
  leaveGuard = guard;
  return () => {
    if (leaveGuard === guard) leaveGuard = null;
  };
}

window.addEventListener("popstate", () => {
  // A jump to a heading (#…) stays on the page; another page waits for the owner's answer,
  // with the address of the page still on screen put back meanwhile.
  if (location.pathname + location.search !== shown && leaveGuard?.dirty()) {
    const target = location.pathname + location.search + location.hash;
    history.pushState(null, "", shown);
    leaveGuard.ask(() => navigate(target));
    return;
  }
  notify();
});

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function parseRoute(pathname: string): Route {
  const decoded = decodeURIComponent(pathname);
  if (decoded === "/proposals") return { page: "proposals" };
  if (decoded === "/activity") return { page: "activity" };
  if (decoded === "/connections") return { page: "connections" };
  if (decoded === "/connections/new") return { page: "connect" };
  if (decoded === "/settings") return { page: "settings" };
  if (decoded.startsWith("/memory/")) return { page: "memory", path: decoded.slice("/memory/".length) || null };
  return { page: "memory", path: null };
}

export function hrefOf(route: Route): string {
  switch (route.page) {
    case "proposals":
      return "/proposals";
    case "activity":
      return "/activity";
    case "connections":
      return "/connections";
    case "connect":
      return "/connections/new";
    case "settings":
      return "/settings";
    case "memory":
      return route.path ? `/memory/${route.path.split("/").map(encodeURIComponent).join("/")}` : "/";
  }
}

export const noteHref = (path: string) => hrefOf({ page: "memory", path });

export function navigate(href: string, options: { replace?: boolean } = {}): void {
  if (href === location.pathname + location.search) return;
  if (leaveGuard?.dirty()) {
    leaveGuard.ask(() => navigate(href, options));
    return;
  }
  if (options.replace) history.replaceState(null, "", href);
  else history.pushState(null, "", href);
  notify();
  window.scrollTo({ top: 0 });
}

/** Removes query parameters from the address, without a reload or a new history entry. */
export function dropParams(names: readonly string[]): void {
  const url = new URL(location.href);
  if (!names.some((name) => url.searchParams.has(name))) return;
  for (const name of names) url.searchParams.delete(name);
  history.replaceState(history.state, "", url.pathname + url.search + url.hash);
  shown = location.pathname + location.search;
}

export function useRoute(): Route {
  const pathname = useSyncExternalStore(subscribe, () => location.pathname);
  return parseRoute(pathname);
}

/** For <a href> elements: in-app navigation without reloading, new tab with modifiers. */
export function onLinkClick(event: MouseEvent<HTMLAnchorElement>): void {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const href = event.currentTarget.getAttribute("href");
  if (!href || !href.startsWith("/")) return;
  event.preventDefault();
  navigate(href);
}
