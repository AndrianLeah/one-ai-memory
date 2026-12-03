/** A tiny router over the History API: the app has five places, no need for more. */

import { type MouseEvent, useSyncExternalStore } from "react";

export type Route =
  | { page: "memory"; path: string | null }
  | { page: "proposals" }
  | { page: "connections" }
  | { page: "connect" }
  | { page: "settings" };

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
window.addEventListener("popstate", notify);

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function parseRoute(pathname: string): Route {
  const decoded = decodeURIComponent(pathname);
  if (decoded === "/proposte") return { page: "proposals" };
  if (decoded === "/connessioni") return { page: "connections" };
  if (decoded === "/connessioni/collega") return { page: "connect" };
  if (decoded === "/impostazioni") return { page: "settings" };
  if (decoded.startsWith("/memoria/")) return { page: "memory", path: decoded.slice("/memoria/".length) || null };
  return { page: "memory", path: null };
}

export function hrefOf(route: Route): string {
  switch (route.page) {
    case "proposals":
      return "/proposte";
    case "connections":
      return "/connessioni";
    case "connect":
      return "/connessioni/collega";
    case "settings":
      return "/impostazioni";
    case "memory":
      return route.path ? `/memoria/${route.path.split("/").map(encodeURIComponent).join("/")}` : "/";
  }
}

export const noteHref = (path: string) => hrefOf({ page: "memory", path });

export function navigate(href: string, options: { replace?: boolean } = {}): void {
  if (href === location.pathname + location.search) return;
  if (options.replace) history.replaceState(null, "", href);
  else history.pushState(null, "", href);
  notify();
  window.scrollTo({ top: 0 });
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
