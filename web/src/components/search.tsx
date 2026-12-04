/** Ctrl K: search every note, by title and by content. */

import { FileText, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { type MemoryIndex, type SearchHit, request, useApi } from "../api.ts";
import { useT } from "../i18n/index.ts";
import { navigate, noteHref } from "../router.ts";
import { Dialog, Kbd, Tag } from "./ui.tsx";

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
    const byTitle = words
      ? (index.data?.files ?? [])
          .filter((f) => fold(`${f.title ?? ""} ${f.path}`).includes(words))
          .slice(0, 5)
          .map((f) => ({ path: f.path, title: f.title ?? f.path, snippet: f.path }))
      : (index.data?.files ?? [])
          .filter((f) => f.updated)
          .sort((a, b) => (b.updated ?? "").localeCompare(a.updated ?? ""))
          .slice(0, 6)
          .map((f) => ({ path: f.path, title: f.title ?? f.path, snippet: f.path }));
    const seen = new Set(byTitle.map((r) => r.path));
    const byContent = hits
      .filter((h) => !seen.has(h.path))
      .map((h) => ({ path: h.path, title: h.title ?? h.path, snippet: h.snippet, byMeaning: h.byMeaning }));
    return [...byTitle, ...byContent];
  }, [hits, index.data, query]);

  useEffect(() => setActive(0), [results.length]);

  const open_ = (path: string) => {
    onClose();
    navigate(noteHref(path));
  };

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
          aria-controls="search-results"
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
      <ul className="search-results" id="search-results" role="listbox">
        {results.map((result, i) => (
          <li key={result.path} role="option" aria-selected={i === active}>
            <button type="button" className={i === active ? "active" : ""} onMouseEnter={() => setActive(i)} onClick={() => open_(result.path)}>
              <FileText size={16} aria-hidden />
              <span className="search-result-text">
                <span className="search-result-title">
                  {result.title}
                  {result.byMeaning && <Tag>{t("app.search.byMeaning")}</Tag>}
                </span>
                <span className="search-result-snippet">{result.snippet}</span>
              </span>
            </button>
          </li>
        ))}
        {query.trim().length >= 2 && results.length === 0 && <li className="search-empty">{t("app.search.empty")}</li>}
      </ul>
    </Dialog>
  );
}
