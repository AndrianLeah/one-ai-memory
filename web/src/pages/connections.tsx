/** Connections: every assistant that can use the memory, its permissions, its recent use. */

import { ArrowRight } from "lucide-react";
import { useApi } from "../api/index.ts";
import { AssistantBadge } from "../assistants.tsx";
import { CLIENTS } from "../clients.ts";
import { ErrorNote, Loading } from "../components/ui.tsx";
import { useT } from "../i18n/index.ts";
import { hrefOf, onLinkClick } from "../router.ts";
import { ago } from "../time.ts";
import { whoOf } from "../who.ts";
import { ConnectionCard } from "./connections/connection-card.tsx";

/** A few of the apps the connect page knows, shown on the invitation card. */
const SAMPLE_APPS = ["Claude", "ChatGPT", "Codex", "Gemini"];
/** How many more the connect page has. */
const MORE_APPS = CLIENTS.length - SAMPLE_APPS.length;

export function ConnectionsPage() {
  const t = useT();
  const data = useApi("GET /api/connections");
  const connectHref = hrefOf({ page: "connect" });

  return (
    <div className="page-wide">
      <header className="page-head">
        <div>
          <h1>{t("app.title.connections")}</h1>
          <p className="page-lede">{t("app.connections.lede")}</p>
        </div>
        <a className="btn btn-primary" href={connectHref} onClick={onLinkClick}>
          {t("app.title.connect")}
        </a>
      </header>

      {data.error && <ErrorNote error={data.error} onRetry={data.reload} />}
      {!data.data && !data.error && <Loading />}
      {data.data && (
        <div className="connection-grid">
          {data.data.connections.map((connection) => (
            <ConnectionCard key={connection.id} connection={connection} />
          ))}
          <section className="card connect-card">
            <h2 className="card-title">{data.data.connections.length ? t("app.connections.connectAnother") : t("app.connections.connectFirst")}</h2>
            <p className="connect-card-text">{t("app.connections.connectText")}</p>
            <div className="connect-card-foot">
              <span className="badge-stack" aria-hidden>
                {SAMPLE_APPS.map((name) => (
                  <AssistantBadge key={name} name={name} size={32} />
                ))}
                <span className="badge badge-more">+{MORE_APPS}</span>
              </span>
              <a className="btn btn-primary" href={connectHref} onClick={onLinkClick}>
                {t("app.connections.chooseApp")} <ArrowRight size={16} aria-hidden />
              </a>
            </div>
          </section>
        </div>
      )}

      <RecentChanges />
    </div>
  );
}

function RecentChanges() {
  const t = useT();
  const recent = useApi("GET /api/history", { limit: 8 });
  return (
    <section className="card recent-card">
      <h2 className="card-title">{t("app.connections.recent")}</h2>
      {recent.error && <ErrorNote error={recent.error} onRetry={recent.reload} />}
      {!recent.data && !recent.error && <Loading />}
      {recent.data && recent.data.commits.length === 0 && <p className="muted">{t("app.connections.noChanges")}</p>}
      <ul className="recent">
        {recent.data?.commits.map((c) => {
          const who = whoOf(c, t("app.you"));
          return (
            <li key={c.sha}>
              <AssistantBadge name={who} client={c.client} size={32} />
              <span className="recent-text">
                <strong>{who}</strong> · {c.subject}
              </span>
              <span className="muted small">{ago(c.date)}</span>
            </li>
          );
        })}
      </ul>
      <p className="muted small">{t("app.connections.readsNote")}</p>
      <a className="link-button" href={hrefOf({ page: "activity" })} onClick={onLinkClick}>
        {t("app.connections.allActivity")} <ArrowRight size={15} aria-hidden />
      </a>
    </section>
  );
}
