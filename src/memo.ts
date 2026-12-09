/**
 * A pure function of a note's text, remembered while the isolate lives. Between two
 * requests the memory rarely changes, so a note's title, summary or folded text is
 * worked out once per version of the note instead of on every request: on the Workers
 * Free plan's 10 ms of CPU, doing it again for every note was most of a search's time.
 * Keyed by the text itself and bounded by the characters it holds, so old versions
 * drop out first.
 */
export function remembered<T>(compute: (text: string) => T, maxChars = 4_000_000): (text: string) => T {
  const cache = new Map<string, T>();
  let chars = 0;
  return (text) => {
    const hit = cache.get(text);
    if (hit !== undefined || cache.has(text)) return hit as T;
    const value = compute(text);
    cache.set(text, value);
    chars += text.length;
    for (const old of cache.keys()) {
      if (chars <= maxChars) break;
      cache.delete(old);
      chars -= old.length;
    }
    return value;
  };
}
