/** Lessons and journals: a list of entries that open, newest first, with a filter once there are many. */

import { useMemo, useState } from "react";
import { fold } from "../../../../src/text.ts";
import { useT } from "../../i18n/index.ts";
import { MarkdownView } from "../../markdown.tsx";
import { parseNotebook } from "../../notebook.ts";
import { shortDate } from "../../time.ts";

export function Notebook({ content }: { content: string }) {
  const t = useT();
  const { preamble, entries } = useMemo(() => parseNotebook(content), [content]);
  const [filter, setFilter] = useState("");
  const words = fold(filter).split(/\s+/).filter(Boolean);
  const shown = words.length ? entries.filter((entry) => words.every((word) => fold(`${entry.title} ${entry.body}`).includes(word))) : entries;
  return (
    <>
      <MarkdownView content={preamble} />
      {entries.length >= 5 && (
        <input className="input notebook-filter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t("app.notebook.filter")} aria-label={t("app.notebook.filter")} />
      )}
      <div className="notebook-entries">
        {shown.map((entry, i) => (
          <details key={entry.line} className="notebook-entry" open={words.length > 0 || i === 0}>
            <summary>
              <span className="notebook-title">{entry.title}</span>
              {(entry.date || entry.author) && (
                <span className="notebook-meta">{[entry.date && shortDate(`${entry.date}T12:00:00`), entry.author].filter(Boolean).join(" · ")}</span>
              )}
            </summary>
            <div className="notebook-body">
              <MarkdownView content={entry.body} />
            </div>
          </details>
        ))}
        {words.length > 0 && shown.length === 0 && <p className="muted">{t("app.notebook.none")}</p>}
      </div>
    </>
  );
}
