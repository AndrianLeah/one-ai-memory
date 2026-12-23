/** Reads a note's outline from the page it is drawn in, and follows the reader (web/src/memory/outline.ts has the rules). */

import { type MouseEvent, type RefObject, useEffect, useState } from "react";
import { itemInView, type OutlineItem, outlineOf, sectionRead } from "../../memory/outline.ts";

export interface Outline {
  items: OutlineItem[];
  active: string | null;
  /** The ## being read: its ### show under it. */
  section: string | null;
  jump: (event: MouseEvent, id: string) => void;
}

/** `content`: the note that is drawn in `article`; undefined while something else is there. */
export function useOutline(article: RefObject<HTMLElement | null>, content: string | undefined): Outline {
  const [items, setItems] = useState<OutlineItem[]>([]);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const headings = content === undefined ? [] : [...(article.current?.querySelectorAll<HTMLElement>("h2[id], h3[id]") ?? [])];
    const found = outlineOf(headings.map((heading) => ({ id: heading.id, text: heading.textContent ?? "", depth: heading.tagName === "H2" ? 2 : 3 })));
    const titles = headings.filter((heading) => found.some((item) => item.id === heading.id));
    const look = () => setActive(found[itemInView(titles.map((title) => title.getBoundingClientRect().top))]?.id ?? null);
    setItems(found);
    look();
    if (!found.length) return;
    window.addEventListener("scroll", look, { passive: true });
    return () => window.removeEventListener("scroll", look);
  }, [article, content]);

  const jump = (event: MouseEvent, id: string) => {
    event.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setActive(id);
  };
  return { items, active, section: sectionRead(items, active), jump };
}
