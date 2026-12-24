/** One assistant in the list: its name, how it is doing, what it may do, its last use. The whole row opens its page. */

import { Check, ChevronRight } from "lucide-react";
import { type CSSProperties, useId } from "react";
import type { Connection } from "../../api/index.ts";
import { AssistantBadge, inkStyle } from "../../assistants.tsx";
import { useT } from "../../i18n/index.ts";
import { hrefOf, onLinkClick } from "../../router.ts";
import { foldersLabel } from "./folders.ts";
import { stateOf } from "./state.ts";
import { MODE_LABEL, skippedLine, usedLine } from "./words.ts";

/** `line` is its place among the lines on the left; `main`: its "Fix" is the page's main button. */
export function AssistantRow({ connection, line, main }: { connection: Connection; line: number; main: boolean }) {
  const t = useT();
  const nameId = useId();
  const state = stateOf(connection);
  const href = hrefOf({ page: "connection", id: connection.id });
  const style = { ...inkStyle(connection.label, connection.clientName), "--line": line } as CSSProperties;
  return (
    <li className={`assistant-row${state === "rules" ? " to-fix" : ""}`} style={style}>
      <span className="assistant-badge">
        <AssistantBadge name={connection.label} client={connection.clientName} size={40} />
      </span>
      <div className="assistant-text">
        <a className="assistant-name" id={nameId} href={href} onClick={onLinkClick}>
          {connection.label}
        </a>
        {state === "works" && (
          <span className="state state-ok">
            <Check size={14} aria-hidden /> {t("app.connections.works")}
          </span>
        )}
        {state === "unused" && <span className="state">{t("app.connections.neverUsed")}</span>}
        {state === "rules" && (
          <>
            <span className="state state-todo">{t("app.connections.needsFix")}</span>
            <span className="assistant-note">{skippedLine(connection)}</span>
          </>
        )}
      </div>
      <div className="assistant-facts">
        <span>
          {t(MODE_LABEL[connection.mode])}
          {connection.folders && <span className="assistant-folders">{foldersLabel(connection.folders)}</span>}
        </span>
        <span>{state !== "unused" && usedLine(connection)}</span>
      </div>
      {state === "rules" ? (
        <a className={`btn ${main ? "btn-primary" : "btn-secondary"} assistant-go`} href={href} onClick={onLinkClick} aria-describedby={nameId}>
          {t("app.connections.fix")}
        </a>
      ) : (
        <ChevronRight className="assistant-go" size={18} aria-hidden />
      )}
    </li>
  );
}
