/** Light, dark, or like the system: saved in this browser only. */

import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

export type ThemeChoice = "light" | "dark" | "system";

const KEY = "oam-theme";
const media = window.matchMedia("(prefers-color-scheme: dark)");
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
media.addEventListener("change", notify);

function read(): ThemeChoice {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

export function setTheme(choice: ThemeChoice): void {
  try {
    if (choice === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // not saved: still applied for this visit
  }
  if (choice === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = choice;
  notify();
}

const isSystemDark = () => media.matches;
const isDark = (choice: ThemeChoice) => choice === "dark" || (choice === "system" && isSystemDark());
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

/**
 * Changes the theme with the new one growing as a circle out of `origin` (the
 * button pressed) until it covers the page. Plain change when the browser has
 * no view transitions, with reduced motion, or when the colors stay the same.
 */
export function changeTheme(choice: ThemeChoice, origin?: Element | null): void {
  const apply = () => flushSync(() => setTheme(choice));
  if (!document.startViewTransition || reducedMotion.matches || isDark(choice) === isDark(read())) {
    apply();
    return;
  }
  const box = origin?.getBoundingClientRect();
  const x = box ? box.left + box.width / 2 : window.innerWidth / 2;
  const y = box ? box.top + box.height / 2 : window.innerHeight / 2;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const transition = document.startViewTransition(apply);
  transition.ready
    .then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 560, easing: "cubic-bezier(.45, 0, .25, 1)", pseudoElement: "::view-transition-new(root)" },
      );
    })
    .catch(() => {
      // the transition was skipped: the theme is already applied
    });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The saved choice and the theme actually shown. */
export function useTheme(): { choice: ThemeChoice; dark: boolean } {
  const choice = useSyncExternalStore(subscribe, read, read);
  const systemDark = useSyncExternalStore(subscribe, isSystemDark, isSystemDark);
  return { choice, dark: choice === "dark" || (choice === "system" && systemDark) };
}
