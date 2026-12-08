/** Ctrl K: search every note, by title and by content. */

import { FileText, Search } from "lucide-react";
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { type MemoryEntry, type MemoryIndex, type SearchHit, request, useApi } from "../api.ts";
import { tn, useT } from "../i18n/index.ts";
import { stripMarkup } from "../markdown.tsx";
import { libraryTitle } from "../pages/memory.tsx";
import { navigate, noteHref } from "../router.ts";
import { Dialog, Kbd, Tag } from "./ui.tsx";

/**
 * A snippet in plain words. The server's window keeps the note's Markdown (assistants read
 * it through memory_search), its lines joined with spaces: headings, quotes, bullets, task
 * boxes, links and emphasis go.
 */
function plainSnippet(text: string): string {
  const words = text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(^|\s)(?:#{1,6}|>|[-*+])(?=\s)/g, "$1")
    .replace(/\[[ xX]\](?=\s)/g, "");
  return stripMarkup(words).replace(/\s+/g, " ").trim();
}

/** The snippet with the query's words in the label weight (accents and case ignored when matching). */
function Highlighted({ text, query }: { text: string; query: string }) {
  const words = [...new Set(fold(query).split(/\s+/).filter((w) => w.length >= 2))];
  if (!words.length) return text;
  // Folding keeps one character per character here (only combining marks go), so offsets match.
  const folded = fold(text);
  if (folded.length !== text.length) return text;
  const marks: Array<[number, number]> = [];
  for (const word of words) {
    for (let at = folded.indexOf(word); at !== -1; at = folded.indexOf(word, at + word.length)) marks.push([at, at + word.length]);
  }
  if (!marks.length) return text;
  marks.sort((a, b) => a[0] - b[0]);
  const parts: ReactNode[] = [];
  let from = 0;
  for (const [start, end] of marks) {
    if (start < from) continue; // overlapping words: the first one wins
    if (start > from) parts.push(text.slice(from, start));
    parts.push(
      <mark key={start} className="search-match">
        {text.slice(start, end)}
      </mark>,
    );
    from = end;
  }
  parts.push(text.slice(from));
  return <>{parts}</>;
}

interface Result {
  path: string;
  title: string;
  snippet: string;
  byMeaning?: boolean;
}

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase();

export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [active, setActive] = useState(0);
  const index = useApi<MemoryIndex>(open ? "/api/memory" : null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setHits([]);
      setActive(0);
      setTimeout(() => input.current?.focus(), 0);
    }
  }, [open]);

  useEffect(() => {
    const words = query.trim();
    if (words.length < 2) {
      setHits([]);
      return;
    }
    const controller = new AbortController();
    // Keyword hits as you type; after a pause, the same search by meaning too (it takes a moment more).
    let byMeaningArrived = false;
    const timer = setTimeout(() => {
      request<{ hits: SearchHit[] }>("GET", `/api/search?q=${encodeURIComponent(words)}`)
        .then((result) => !controller.signal.aborted && !byMeaningArrived && setHits(result.hits))
        .catch(() => !controller.signal.aborted && !byMeaningArrived && setHits([]));
    }, 180);
    const pause = setTimeout(() => {
      request<{ hits: SearchHit[]; mode: "hybrid" | "keyword" }>("GET", `/api/search?q=${encodeURIComponent(words)}&meaning=1`)
        .then((result) => {
          if (controller.signal.aborted || result.mode !== "hybrid") return;
          byMeaningArrived = true;
          setHits(result.hits);
        })
        .catch(() => undefined);
    }, 650);
    return () => {
      controller.abort();
      clearTimeout(timer);
      clearTimeout(pause);
    };
  }, [query]);

  const results = useMemo<Result[]>(() => {
    const words = fold(query.trim());
    const files = index.data?.files ?? [];
    const proposalsFile = index.data?.proposalsFile ?? "";
    // The library's names, so a note is called the same in both places.
    const nameOf = (file: MemoryEntry) => libraryTitle(file, proposalsFile);
    const byTitle = words
      ? files
          .filter((f) => fold(`${nameOf(f)} ${f.title ?? ""} ${f.path}`).includes(words))
          .slice(0, 5)
          .map((f) => ({ path: f.path, title: nameOf(f), snippet: f.path }))
      : files
          .filter((f) => f.updated)
          .sort((a, b) => (b.updated ?? "").localeCompare(a.updated ?? ""))
          .slice(0, 6)
          .map((f) => ({ path: f.path, title: nameOf(f), snippet: f.path }));
    const seen = new Set(byTitle.map((r) => r.path));
    const byContent = hits
      .filter((h) => !seen.has(h.path))
      .map((h) => {
        const file = files.find((f) => f.path === h.path);
        return { path: h.path, title: file ? nameOf(file) : (h.title ?? h.path), snippet: plainSnippet(h.snippet), byMeaning: h.byMeaning };
      });
    return [...byTitle, ...byContent];
  }, [hits, index.data, query]);

  useEffect(() => setActive(0), [results.length]);

  const open_ = (path: string) => {
    onClose();
    navigate(noteHref(path));
  };

  // A combobox: focus stays in the field, the arrows move the active result, and the result
  // count is spoken (the visible "no notes" line is for the eyes only).
  const listId = useId();
  const optionId = (i: number) => `${listId}-${i}`;
  const searching = query.trim().length >= 2;
  return (
    <Dialog open={open} onClose={onClose} title={<span className="sr-only">{t("app.search.title")}</span>} wide>
      <div className="search-box">
        <Search size={18} aria-hidden />
        <input
          ref={input}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("app.search.title")}
          aria-label={t("app.search.title")}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={results.length > 0}
          aria-controls={listId}
          aria-activedescendant={results[active] ? optionId(active) : undefined}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActive((a) => Math.min(a + 1, results.length - 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (event.key === "Enter" && results[active]) {
              event.preventDefault();
              open_(results[active].path);
            }
          }}
        />
        <Kbd>Esc</Kbd>
      </div>
      <p className="search-caption">{query.trim() ? t("app.search.results") : t("app.search.recent")}</p>
      <p className="sr-only" role="status">
        {!searching ? "" : results.length ? tn("app.search.count", results.length) : t("app.search.empty")}
      </p>
      <ul className="search-results" id={listId} role="listbox" aria-label={t("app.search.title")}>
        {results.map((result, i) => (
          <li key={result.path} id={optionId(i)} role="option" aria-selected={i === active}>
            <button
              type="button"
              tabIndex={-1}
              className={i === active ? "active" : ""}
              onMouseEnter={() => setActive(i)}
              onClick={() => open_(result.path)}
            >
              <FileText size={16} aria-hidden />
              <span className="search-result-text">
                <span className="search-result-title">
                  {result.title}
                  {result.byMeaning && <Tag>{t("app.search.byMeaning")}</Tag>}
                </span>
                <span className="search-result-snippet">
                  <Highlighted text={result.snippet} query={query} />
                </span>
              </span>
            </button>
          </li>
        ))}
        {searching && results.length === 0 && (
          <li className="search-empty" role="presentation" aria-hidden>
            {t("app.search.empty")}
          </li>
        )}
      </ul>
    </Dialog>
  );
}
