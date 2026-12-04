/** Connections: every assistant that can use the memory, its permissions, its recent use. */

import { ArrowRight, Pencil } from "lucide-react";
import { type CSSProperties, type FormEvent, useId, useState } from "react";
import { type Change, type Connection, type Connections, invalidate, request, useApi } from "../api.ts";
import { AssistantBadge, assistantOf } from "../assistants.tsx";
import { Button, Dialog, ErrorNote, Loading, Tag, toast } from "../components/ui.tsx";
import { tn, useT } from "../i18n/index.ts";
import { hrefOf, onLinkClick } from "../router.ts";
import { ago, shortDate } from "../time.ts";

/** A few of the apps the connect page knows, shown on the invitation card. */
const SAMPLE_APPS = ["Claude", "ChatGPT", "Codex", "Gemini"];
/** How many more apps the connect page lists (Cursor, Grok Build, VS Code, LM Studio, Claude Code, Antigravity). */
const MORE_APPS = 6;

export function ConnectionsPage() {
  const t = useT();
  const data = useApi<Connections>("/api/connections");
  const recent = useApi<{ commits: Change[] }>("/api/history?limit=8");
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
                  <AssistantBadge key={name} name={name} size={30} />
                ))}
                <span className="badge badge-more">+{MORE_APPS}</span>
              </span>
              <a className="btn btn-primary" href={connectHref} onClick={onLinkClick}>
                {t("app.connections.chooseApp")} <ArrowRight size={17} aria-hidden />
              </a>
            </div>
          </section>
        </div>
      )}

      <section className="card recent-card">
        <h2 className="card-title">{t("app.connections.recent")}</h2>
        {recent.data && recent.data.commits.length === 0 && <p className="muted">{t("app.connections.noChanges")}</p>}
        <ul className="recent">
          {recent.data?.commits.map((c) => {
            const who = c.client === "web" ? t("app.you") : c.label;
            return (
              <li key={c.sha}>
                <AssistantBadge name={who} client={c.client} size={30} />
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
    </div>
  );
}

function ConnectionCard({ connection }: { connection: Connection }) {
  const t = useT();
  const [revoking, setRevoking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(connection.label);
  const nameId = useId();
  const hintId = useId();
  const color = assistantOf(connection.label, connection.clientName).color;
  const max = Math.max(1, ...connection.activity);
  const client = connection.clientName && connection.clientName !== connection.label ? connection.clientName : null;
  const connected = t("app.connections.connectedOn", { date: shortDate(connection.createdAt) });

  const revoke = async () => {
    setBusy(true);
    try {
      await request("POST", "/api/connections/revoke", { id: connection.id });
      toast(t("app.connections.revoked", { name: connection.label }));
      invalidate("/api/connections");
    } catch (e) {
      toast((e as Error).message, "danger");
    } finally {
      setBusy(false);
      setRevoking(false);
    }
  };

  const openRename = () => {
    setName(connection.label);
    setRenaming(true);
  };

  const rename = async (event?: FormEvent) => {
    event?.preventDefault();
    const label = name.trim();
    if (!label || label === connection.label) {
      setRenaming(false);
      return;
    }
    setBusy(true);
    try {
      await request("POST", "/api/connections/rename", { id: connection.id, label });
      toast(t("app.connections.renamed", { name: label }));
      invalidate("/api/connections");
      setRenaming(false);
    } catch (e) {
      toast((e as Error).message, "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card connection-card">
      <header className="connection-head">
        <AssistantBadge name={connection.label} client={connection.clientName} size={44} />
        <span className="connection-name">
          <strong>{connection.label}</strong>
          <span className="muted small">{client ? `${client} · ${connected}` : connected}</span>
        </span>
        <Tag tone={connection.canWrite ? "accent" : "neutral"}>
          {connection.canWrite ? t("app.connections.readWrite") : t("app.connections.readOnly")}
        </Tag>
      </header>
      <div
        className="bars"
        role="img"
        aria-label={tn("app.connections.activeDays", connection.activity.filter(Boolean).length)}
        style={{ "--bar-color": color } as CSSProperties}
      >
        {connection.activity.map((value, i) => (
          <span key={i} className={value ? "bar" : "bar bar-empty"} style={{ "--h": value / max } as CSSProperties} />
        ))}
      </div>
      <footer className="connection-foot">
        <span className="small">
          <span className="muted">{t("app.connections.lastUsed")}</span>{" "}
          {connection.lastUsed ? ago(connection.lastUsed) : t("app.connections.notYet")}
        </span>
        <span className="connection-actions">
          <Button kind="ghost" onClick={openRename}>
            <Pencil size={15} aria-hidden />
            {t("app.connections.rename")}
          </Button>
          <Button kind="ghost" onClick={() => setRevoking(true)}>
            {t("app.connections.revoke")}
          </Button>
        </span>
      </footer>
      <Dialog
        open={renaming}
        onClose={() => setRenaming(false)}
        title={t("app.connections.renameTitle")}
        footer={
          <>
            <Button kind="ghost" onClick={() => setRenaming(false)}>
              {t("app.common.cancel")}
            </Button>
            <Button kind="primary" busy={busy} disabled={!name.trim()} onClick={() => void rename()}>
              {t("app.connections.renameSave")}
            </Button>
          </>
        }
      >
        <form className="rename-form" onSubmit={rename}>
          <label className="rename-label" htmlFor={nameId}>
            {t("app.connections.renameLabel")}
          </label>
          <input
            id={nameId}
            className="input"
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            onFocus={(e) => e.target.select()}
            aria-describedby={hintId}
            autoFocus
          />
          <p id={hintId} className="muted small">
            {t("app.connections.renameHint")}
          </p>
        </form>
      </Dialog>
      <Dialog
        open={revoking}
        onClose={() => setRevoking(false)}
        title={t("app.connections.revokeTitle", { name: connection.label })}
        footer={
          <>
            <Button kind="ghost" onClick={() => setRevoking(false)}>
              {t("app.common.cancel")}
            </Button>
            <Button kind="danger" busy={busy} onClick={revoke}>
              {t("app.connections.revoke")}
            </Button>
          </>
        }
      >
        <p>{t("app.connections.revokeText")}</p>
      </Dialog>
    </section>
  );
}
