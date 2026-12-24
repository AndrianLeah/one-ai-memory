/** Assistants: everything that uses the memory, how each one is doing, and the last changes. */

import { ArrowRight, Plus } from "lucide-react";
import type { CSSProperties } from "react";
import { type MemoryIndex, type Resource, useApi } from "../api/index.ts";
import { AssistantBadge, inkStyle } from "../assistants.tsx";
import { ErrorNote, Loading } from "../components/ui.tsx";
import { useT } from "../i18n/index.ts";
import { notesLine } from "../library.ts";
import { hrefOf, onLinkClick } from "../router.ts";
import { ago } from "../time.ts";
import { whoOf } from "../who.ts";
import { AssistantRow } from "./connections/assistant-row.tsx";
import { toFixFirst } from "./connections/state.ts";
import { summaryOf } from "./connections/words.ts";

/** A few of the apps the connect page knows, shown while none is connected. */
const SAMPLE_APPS = ["Claude", "ChatGPT", "Codex", "Gemini"];

export function ConnectionsPage({ index }: { index: Resource<MemoryIndex> }) {
  const t = useT();
  const { data, error, reload } = useApi("GET /api/connections");
  const connectHref = hrefOf({ page: "connect" });
  const connections = data && toFixFirst(data.connections);

  return (
    <div className="page-wide">
      <header className="page-head">
        <div>
          <h1>{t("app.title.connections")}</h1>
          {/* The line keeps its height while the list loads. */}
          <p className="page-lede">{connections ? summaryOf(connections) : "\u00a0"}</p>
        </div>
        {connections?.length !== 0 && (
          <a className="btn btn-secondary" href={connectHref} onClick={onLinkClick}>
            <Plus size={18} aria-hidden /> {t("app.title.connect")}
          </a>
        )}
      </header>

      {error && <ErrorNote error={error} onRetry={reload} />}
      {!connections && !error && <Loading />}
      {connections?.length === 0 && (
        <section className="task">
          <span className="badge-stack" aria-hidden>
            {SAMPLE_APPS.map((name) => (
              <AssistantBadge key={name} name={name} size={40} />
            ))}
          </span>
          <div className="task-text">
            <h2>{t("app.connections.connectFirst")}</h2>
          </div>
          <a className="btn btn-primary" href={connectHref} onClick={onLinkClick}>
            {t("app.connections.chooseApp")} <ArrowRight size={16} aria-hidden />
          </a>
        </section>
      )}
      {connections && connections.length > 0 && (
        <div className="assistants" style={{ "--lines": connections.length } as CSSProperties}>
          {/* From each circle a line in its ink goes down to the memory: every assistant shares it. */}
          <ul className="assistant-list">
            {connections.map((connection, i) => (
              <AssistantRow key={connection.id} connection={connection} line={i} main={i === 0} />
            ))}
          </ul>
          <div className="assistants-memory">
            <div className="task-text">
              <h2>{t("app.connections.memory")}</h2>
              <p>{index.data ? notesLine(index.data.files) : "\u00a0"}</p>
            </div>
            <a className="btn btn-secondary" href={hrefOf({ page: "memory", path: null })} onClick={onLinkClick}>
              {t("app.today.open")}
            </a>
          </div>
        </div>
      )}

      <RecentChanges />
    </div>
  );
}

function RecentChanges() {
  const t = useT();
  const recent = useApi("GET /api/history", { limit: 3 });
  return (
    <section className="page-part">
      <h2>{t("app.connections.recent")}</h2>
      {recent.error && <ErrorNote error={recent.error} onRetry={recent.reload} />}
      {!recent.data && !recent.error && <Loading />}
      {recent.data && recent.data.commits.length === 0 && <p className="muted">{t("app.connections.noChanges")}</p>}
      <ul className="recent">
        {recent.data?.commits.map((c) => (
          <li key={c.sha} style={inkStyle(c.label, c.client)}>
            <span className="inked">
              <span className="recent-subject">{c.subject}</span>
              <span className="recent-who">{whoOf(c, t("app.you"))}</span>
            </span>
            <span className="recent-when">{ago(c.date)}</span>
          </li>
        ))}
      </ul>
      <a className="link-button" href={hrefOf({ page: "activity" })} onClick={onLinkClick}>
        {t("app.connections.allActivity")} <ArrowRight size={15} aria-hidden />
      </a>
    </section>
  );
}
