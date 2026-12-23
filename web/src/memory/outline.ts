/** A note's outline, beside it: its sections, and the one being read. Pure: Node tests it. */

export interface OutlineItem {
  id: string;
  text: string;
  /** The ## a ### belongs to; null for a ##. */
  parent: string | null;
}

/** The ## headings and the ### inside them. A ### before any ## is left out: a notebook made only of ### entries has no outline. */
export function outlineOf(headings: Array<{ id: string; text: string; depth: 2 | 3 }>): OutlineItem[] {
  let section: string | null = null;
  return headings.flatMap(({ id, text, depth }) => {
    if (depth === 2) section = id;
    else if (section === null) return [];
    return [{ id, text, parent: depth === 2 ? null : section }];
  });
}

/** How far under the top of the window a title is when its section counts as the one being read. */
const READING_LINE = 140;

/** Which heading is being read, from how far each is from the top of the window: the last one that went by, or the first. */
export const itemInView = (tops: number[]): number => Math.max(0, tops.findLastIndex((top) => top < READING_LINE));

/** The ## being read: its ### show under it. */
export function sectionRead(items: OutlineItem[], active: string | null): string | null {
  const item = items.find(({ id }) => id === active);
  return item ? (item.parent ?? item.id) : null;
}
