/** One assistant: how it is doing, what it may do and see, its last two weeks, its name, its end. */

import { Check, ChevronLeft, Copy } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { type Connection, useApi } from "../api/index.ts";
import { AssistantBadge } from "../assistants.tsx";
import { onboardMessage } from "../clients.ts";
import { Button, ErrorNote, Loading } from "../components/ui.tsx";
import { useCopy } from "../hooks.ts";
import { useT } from "../i18n/index.ts";
import { hrefOf, navigate, onLinkClick } from "../router.ts";
import { AccessForm } from "./connections/access-form.tsx";
import { RegenerateDialog, RenameDialog, RevokeDialog } from "./connections/dialogs.tsx";
import { RecentUse } from "./connections/recent-use.tsx";
import { guideOf, stateOf } from "./connections/state.ts";
import { aboutLine, skippedLine } from "./connections/words.ts";

export function ConnectionPage({ id }: { id: string }) {
  const t = useT();
  const { data, error, reload } = useApi("GET /api/connections");
  const connection = data?.connections.find((one) => one.id === id);
  useEffect(() => {
    document.title = `${connection?.label ?? t("app.title.connections")} · One AI Memory`;
  }, [connection?.label, t]);

  return (
    <div className="page-wide">
      <a className="back-link" href={hrefOf({ page: "connections" })} onClick={onLinkClick}>
        <ChevronLeft size={16} aria-hidden /> {t("app.title.connections")}
      </a>
      {error && <ErrorNote error={error} onRetry={reload} />}
      {!data && !error && <Loading />}
      {data && !connection && (
        <header className="page-head">
          <div>
            <h1>{t("app.connection.goneTitle")}</h1>
            <p className="page-lede">{t("app.connection.goneText")}</p>
          </div>
        </header>
      )}
      {connection && <Assistant connection={connection} />}
    </div>
  );
}

function Assistant({ connection }: { connection: Connection }) {
  const t = useT();
  const [asking, setAsking] = useState<"rename" | "regenerate" | "revoke" | null>(null);
  const done = () => setAsking(null);
  const { label, clientName, kind } = connection;
  return (
    <>
      <header className="assistant-head">
        <AssistantBadge name={label} client={clientName} size={40} />
        <div>
          <h1>{label}</h1>
          <p>{aboutLine(connection)}</p>
        </div>
        <div className="assistant-head-actions">
          {kind === "token" && (
            <Button kind="ghost" onClick={() => setAsking("regenerate")}>
              {t("app.connections.regenerateToken")}
            </Button>
          )}
          <Button onClick={() => setAsking("rename")}>{t("app.connections.rename")}</Button>
        </div>
      </header>

      {stateOf(connection) === "rules" && <ReadTheRules connection={connection} />}

      <AccessForm connection={connection}>
        <RecentUse connection={connection} />
      </AccessForm>

      <div className="page-end">
        <Button kind="danger-line" onClick={() => setAsking("revoke")}>
          {t("app.connection.disconnect", { name: label })}
        </Button>
        <p>{t("app.connection.disconnectText")}</p>
      </div>

      <RenameDialog open={asking === "rename"} onClose={done} connection={connection} />
      <RevokeDialog open={asking === "revoke"} onClose={done} connection={connection} onRevoked={() => navigate(hrefOf({ page: "connections" }))} />
      {kind === "token" && <RegenerateDialog open={asking === "regenerate"} onClose={done} connection={connection} />}
    </>
  );
}

/** Some of its chats start without the owner's rules: the message that makes it read them every time. */
function ReadTheRules({ connection }: { connection: Connection }) {
  const t = useT();
  const titleId = useId();
  const messageId = useId();
  const text = useRef<HTMLParagraphElement>(null);
  const { copied, copy } = useCopy(text);
  const message = onboardMessage(t);
  const guide = guideOf(connection);
  return (
    <section className="task task-tall" aria-labelledby={titleId}>
      <div className="task-text">
        <h2 id={titleId}>{t("app.connection.rules.title")}</h2>
        <p>
          {skippedLine(connection)} {t("app.connection.rules.text", { name: connection.label })}
        </p>
      </div>
      <div className="task-message">
        <p id={messageId} ref={text}>
          {message}
        </p>
      </div>
      <div className="task-actions">
        <Button kind="primary" aria-describedby={messageId} onClick={() => void copy(message)}>
          {copied ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
          <span aria-live="polite">{copied ? t("connect.copied") : t("app.connection.rules.copy")}</span>
        </Button>
        <a className="btn btn-ghost" href={`${hrefOf({ page: "connect" })}${guide ? `#${guide}` : ""}`} onClick={onLinkClick}>
          {t("app.connection.rules.guide")}
        </a>
      </div>
    </section>
  );
}
