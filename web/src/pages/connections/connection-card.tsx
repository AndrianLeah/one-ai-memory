/** One assistant that can use the memory: its name, what it may do, two weeks of use, and its actions. */

import { type CSSProperties, useId, useState } from "react";
import type { Connection } from "../../api/index.ts";
import { AssistantBadge } from "../../assistants.tsx";
import { type ClientId, clientOf } from "../../clients.ts";
import { Button, Tag } from "../../components/ui.tsx";
import { tn, useT } from "../../i18n/index.ts";
import { hrefOf, onLinkClick } from "../../router.ts";
import { ago, shortDate } from "../../time.ts";
import { assistantOf } from "../../who.ts";
import { AccessDialog } from "./access-dialog.tsx";
import { foldersLabel } from "./folders.ts";
import { MoreActions } from "./more-actions.tsx";

const MODE_LABEL = {
  write: "app.connections.readWrite",
  propose: "app.connections.proposes",
  read: "app.connections.readOnly",
} as const;

export function ConnectionCard({ connection }: { connection: Connection }) {
  const t = useT();
  const [accessOpen, setAccessOpen] = useState(false);
  // Every card has the same controls (a token's menu has Regenerate too): the connection's name describes them.
  const labelId = useId();
  const color = assistantOf(connection.label, connection.clientName).color;
  const max = Math.max(1, ...connection.activity);
  // A token has no app of its own: "Token" stands where an OAuth connection names its app.
  const client =
    connection.kind === "token" ? t("app.connections.token") : connection.clientName && connection.clientName !== connection.label ? connection.clientName : null;
  const connected = t("app.connections.connectedOn", { date: shortDate(connection.createdAt) });

  return (
    <section className="card connection-card" aria-labelledby={labelId}>
      <header className="connection-head">
        <AssistantBadge name={connection.label} client={connection.clientName} size={32} />
        <span className="connection-name">
          <strong id={labelId}>{connection.label}</strong>
          <span className="muted small">
            {[client, connected, connection.folders && foldersLabel(connection.folders)].filter(Boolean).join(" · ")}
          </span>
        </span>
        <Tag tone={connection.mode === "read" ? "neutral" : "accent"}>{t(MODE_LABEL[connection.mode])}</Tag>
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
        <span className="connection-use">
          <span className="small">
            <span className="muted">{t("app.connections.lastUsed")}</span>{" "}
            {connection.lastUsed ? ago(connection.lastUsed) : t("app.connections.notYet")}
          </span>
          <ChatsLine connection={connection} />
        </span>
        <span className="connection-actions">
          <Button kind="ghost" onClick={() => setAccessOpen(true)} aria-describedby={labelId}>
            {t("app.connections.access")}
          </Button>
          <MoreActions connection={connection} labelId={labelId} />
        </span>
      </footer>
      <AccessDialog open={accessOpen} onClose={() => setAccessOpen(false)} connection={connection} />
    </section>
  );
}

/**
 * How its chats of the last two weeks went: how many read the rules (memory_context) and saved
 * or proposed something. When some skipped the rules, a link to the app's guide, whose line for
 * the app's preferences makes it read them every time.
 */
function ChatsLine({ connection }: { connection: Connection }) {
  const t = useT();
  const { chats, loaded, saved } = connection.chats;
  if (!chats) return null;
  const parts = [t("app.connections.rulesRead", { n: loaded })];
  if (connection.mode === "write") parts.push(t("app.connections.savedIn", { n: saved }));
  if (connection.mode === "propose") parts.push(t("app.connections.proposedIn", { n: saved }));
  const skipped = chats - loaded;
  const client = guideOf(connection);
  return (
    <span className="connection-chats small">
      <span>
        {tn("app.connections.chats", chats)}: {parts.join(", ")}
      </span>
      {/* One skip now and then is noise: the hint is for more than one chat in ten. */}
      {skipped * 10 > chats && (
        <a href={`${hrefOf({ page: "connect" })}${client ? `#${client}` : ""}`} onClick={onLinkClick}>
          {t("app.connections.skippedRules", { n: skipped })}
        </a>
      )}
    </span>
  );
}

/** The connect page's guide for the app behind a connection, when it can tell which. */
const guideOf = (connection: Connection): ClientId | null =>
  connection.kind === "token" ? "cloud" : (clientOf(connection.label, connection.clientName)?.id ?? null);
