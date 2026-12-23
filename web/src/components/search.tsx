/** Ctrl K: search every note, by title and by content. */

import { FileText, Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { fold } from "../../../src/text.ts";
import { type MemoryEntry, type SearchHit, request, useApi } from "../api/index.ts";
import { marked, plainSnippet } from "../highlight.ts";
import { tn, useT } from "../i18n/index.ts";
import { pressed } from "../keys.ts";
import { libraryTitle } from "../library.ts";
import { navigate, noteHref } from "../router.ts";
import { Dialog } from "./dialog.tsx";
import { ErrorNote, Kbd, Tag } from "./ui.tsx";

/** The snippet with the query's words in the label weight. */
function Highlighted({ text, query }: { text: string; query: string }) {
  return marked(text, query).map((part, i) =>
    part.found ? (
      <mark key={i} className="search-match">
        {part.text}
      </mark>
    ) : (
      part.text
    ),
  );
}

interface Result {
  path: string;
  title: string;
  snippet: string;
  byMeaning?: boolean;
}

/** The last answer from the server, and the words it is for. */
interface Answer {
  words: string;
  hits: SearchHit[];
  error: Error | null;
}

const NOTHING: Answer = { words: "", hits: [], error: null };

export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [answer, setAnswer] = useState(NOTHING);
  const [tries, setTries] = useState(0);
  const [active, setActive] = useState(0);
  const index = useApi(open ? "GET /api/memory" : null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setAnswer(NOTHING);
      setActive(0);
      setTimeout(() => input.current?.focus(), 0);
    }
  }, [open]);

  const words = query.trim();
  const searching = words.length >= 2;
  useEffect(() => {
    if (!searching) {
      setAnswer(NOTHING);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    // Keyword hits as you type; after a pause, the same search by meaning too (it takes a moment more).
    let byMeaningArrived = false;
    const byWords = (next: Omit<Answer, "words">) => {
      if (!signal.aborted && !byMeaningArrived) setAnswer({ words, ...next });
    };
    const timer = setTimeout(() => {
      request("GET /api/search", { query: { q: words }, signal }).then(
        ({ hits }) => byWords({ hits, error: null }),
        (error: Error) => byWords({ hits: [], error }),
      );
    }, 180);
    const pause = setTimeout(() => {
      request("GET /api/search", { query: { q: words, meaning: 1 }, signal })
        .then(({ hits, mode }) => {
          if (signal.aborted || mode !== "hybrid") return;
          byMeaningArrived = true;
          setAnswer({ words, hits, error: null });
        })
        .catch(() => undefined);
    }, 650);
    return () => {
      controller.abort();
      clearTimeout(timer);
      clearTimeout(pause);
    };
  }, [words, searching, tries]);

  const results = useMemo<Result[]>(() => {
    const wanted = fold(words);
    const files = index.data?.files ?? [];
    const proposalsFile = index.data?.proposalsFile ?? "";
    // The library's names, so a note is called the same in both places.
    const nameOf = (file: MemoryEntry) => libraryTitle(file, proposalsFile);
    const byTitle = wanted
      ? files
          .filter((f) => fold(`${nameOf(f)} ${f.title ?? ""} ${f.path}`).includes(wanted))
          .slice(0, 5)
          .map((f) => ({ path: f.path, title: nameOf(f), snippet: f.path }))
      : files
          .filter((f) => f.updated)
          .sort((a, b) => (b.updated ?? "").localeCompare(a.updated ?? ""))
          .slice(0, 6)
          .map((f) => ({ path: f.path, title: nameOf(f), snippet: f.path }));
    const seen = new Set(byTitle.map((r) => r.path));
    const byContent = answer.hits
      .filter((h) => !seen.has(h.path))
      .map((h) => {
        const file = files.find((f) => f.path === h.path);
        return { path: h.path, title: file ? nameOf(file) : (h.title ?? h.path), snippet: plainSnippet(h.snippet), byMeaning: h.byMeaning };
      });
    return [...byTitle, ...byContent];
  }, [answer.hits, index.data, words]);

  useEffect(() => setActive(0), [words, results.length]);

  const open_ = (path: string) => {
    onClose();
    navigate(noteHref(path));
  };

  // A combobox: focus stays in the field, the arrows move the active result, and the result
  // count is spoken (the visible "no notes" line is for the eyes only).
  const listId = useId();
  const optionId = (i: number) => `${listId}-${i}`;
  const move = (to: number) => {
    setActive(to);
    document.getElementById(optionId(to))?.scrollIntoView({ block: "nearest" });
  };
  // Nothing was found only once the server has said so.
  const failed = searching && answer.words === words ? answer.error : null;
  const empty = searching && answer.words === words && !failed && results.length === 0;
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
            if (!results.length) return;
            if (pressed(event, "ArrowDown")) move(Math.min(active + 1, results.length - 1));
            else if (pressed(event, "ArrowUp")) move(Math.max(active - 1, 0));
            else if (pressed(event, "Enter") && results[active]) open_(results[active].path);
            else return;
            event.preventDefault();
          }}
        />
        <Kbd>Esc</Kbd>
      </div>
      <p className="search-caption">{words ? t("app.search.results") : t("app.search.recent")}</p>
      <p className="sr-only" role="status">
        {searching && results.length > 0 ? tn("app.search.count", results.length) : empty ? t("app.search.empty") : ""}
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
        {empty && (
          <li className="search-empty" role="presentation" aria-hidden>
            {t("app.search.empty")}
          </li>
        )}
      </ul>
      {failed && <ErrorNote error={failed} onRetry={() => setTries(tries + 1)} />}
    </Dialog>
  );
}
