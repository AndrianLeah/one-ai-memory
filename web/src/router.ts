/** A tiny router over the History API: the app has six places, no need for more. */

import { type MouseEvent, useSyncExternalStore } from "react";
import { decoded, parseRoute, type Route } from "./route.ts";

export { hrefOf, noteHref, type Route } from "./route.ts";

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

/** The heading the address names, until the note that has it scrolls there. */
let heading = decoded(location.hash.slice(1));

/** The heading to scroll to on arriving at a note (#…), given once: the note's text comes after its address. */
export function takeHeading(): string {
  const id = heading;
  heading = "";
  return id;
}

/** Does what would lose the page's unsaved work: at once if there is none, else when the owner agrees to discard it. */
export function leaveFirst(leave: () => void): void {
  if (leaveGuard?.dirty()) leaveGuard.ask(leave);
  else leave();
}

export function navigate(href: string, options: { replace?: boolean } = {}): void {
  const [address = "", hash = ""] = href.split("#");
  if (address === location.pathname + location.search) {
    if (hash) location.hash = hash; // the browser goes to the heading by itself
    return;
  }
  if (leaveGuard?.dirty()) {
    leaveGuard.ask(() => navigate(href, options));
    return;
  }
  if (options.replace) history.replaceState(null, "", href);
  else history.pushState(null, "", href);
  heading = decoded(hash);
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
  const pathname = useSyncExternalStore(subscribe, () => location.pathname, () => location.pathname);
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
