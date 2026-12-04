/** One change to the memory, opened to show what it did: the Activity page and a note's history. */

import type { ReactNode } from "react";
import { type Change, type CommitDetail, useApi } from "../api.ts";
import { AssistantBadge } from "../assistants.tsx";
import { type MessageKey, useT } from "../i18n/index.ts";
import { noteHref, onLinkClick } from "../router.ts";
import { ErrorNote, Loading } from "./ui.tsx";

/** A unified diff, line by line: added in green, removed in red, the rest muted. */
export function Diff({ patch }: { patch: string | null }) {
  const t = useT();
  if (!patch) return <p className="muted small">{t("app.activity.noPatch")}</p>;
  return (
    <pre className="diff">
      {patch.split("\n").map((line, i) => {
        if (line.startsWith("@@") || line.startsWith("\\")) {
          return (
            <span key={i} className="diff-hunk">
              {line}
            </span>
          );
        }
        const kind = line[0] === "+" ? "add" : line[0] === "-" ? "del" : "ctx";
        return (
          <span key={i} className={`diff-${kind}`}>
            {kind === "add" ? "+ " : kind === "del" ? "− " : "  "}
            {line.slice(1)}
          </span>
        );
      })}
    </pre>
  );
}

export const whoOf = (change: Change, you: string) => (change.client === "web" ? you : change.label);

/** A row that opens on click; open, it loads the change and shows its files, their diffs and the actions. */
export function ChangeRow({
  change,
  when,
  open,
  onToggle,
  actions,
}: {
  change: Change;
  when: string;
  open: boolean;
  onToggle: () => void;
  actions?: (detail: CommitDetail) => ReactNode;
}) {
  const t = useT();
  const who = whoOf(change, t("app.you"));
  return (
    <li className={`change${open ? " open" : ""}`}>
      <button type="button" className="change-head" aria-expanded={open} onClick={onToggle}>
        <AssistantBadge name={who} client={change.client} size={28} />
        <span className="change-text">
          {who} · {change.subject}
          {change.sensitive && <span className="tag tag-warning">{t("app.history.sensitive")}</span>}
        </span>
        <span className="change-time">{when}</span>
      </button>
      {open && <ChangeBody sha={change.sha} actions={actions} />}
    </li>
  );
}

function ChangeBody({ sha, actions }: { sha: string; actions?: (detail: CommitDetail) => ReactNode }) {
  const t = useT();
  const detail = useApi<CommitDetail>(`/api/commit?sha=${sha}`);
  if (detail.error) return <ErrorNote error={detail.error} onRetry={detail.reload} />;
  if (!detail.data) return <Loading />;
  return (
    <div className="change-body">
      {detail.data.files.map((file) => (
        <div key={file.path} className="change-file">
          <p className="change-path">
            {/\.md$/i.test(file.path) && file.status !== "removed" ? (
              <a href={noteHref(file.path)} onClick={onLinkClick}>
                {file.path}
              </a>
            ) : (
              file.path
            )}
            {" · "}
            {t(STATUS[file.status] ?? "app.activity.modified")}
            {file.previous && ` (${file.previous})`}
          </p>
          <Diff patch={file.patch} />
        </div>
      ))}
      {actions && <div className="change-actions">{actions(detail.data)}</div>}
    </div>
  );
}

const STATUS: Record<string, MessageKey> = {
  added: "app.activity.added",
  modified: "app.activity.modified",
  removed: "app.activity.removed",
  renamed: "app.activity.renamed",
};
