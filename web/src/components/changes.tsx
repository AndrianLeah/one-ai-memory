/** One change to the memory, opened to show what it did: the Activity page and a note's history. */

import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { splitLines } from "../../../src/text.ts";
import { type Change, type CommitDetail, useApi } from "../api/index.ts";
import { inkStyle } from "../assistants.tsx";
import { type MessageKey, useT } from "../i18n/index.ts";
import { noteHref, onLinkClick } from "../router.ts";
import { whoOf } from "../who.ts";
import { ErrorNote, Loading } from "./ui.tsx";

/** What was there and what there is now, side by side (one over the other on a phone). */
export function Halves({ titles: [then, now], before, after }: { titles: [string, string]; before: ReactNode; after: ReactNode }) {
  return (
    <div className="halves">
      <div>
        <p className="half-title">{then}</p>
        {before}
      </div>
      <div className="half-new">
        <p className="half-title">{now}</p>
        {after}
      </div>
    </div>
  );
}

/** A unified diff: lines only added or only removed as a list; lines that changed as before and after. */
export function Diff({ patch }: { patch: string | null }) {
  const t = useT();
  if (!patch) return <p className="muted small">{t("app.activity.noPatch")}</p>;
  // Unchanged blank lines only push the change away.
  const lines = splitLines(patch).filter((line) => !line.startsWith("\\") && line.trim() !== "");
  const has = (sign: string) => lines.some((line) => line[0] === sign);
  if (!has("+") || !has("-")) return <DiffLines lines={lines} />;
  const without = (sign: string) => <DiffLines lines={lines.filter((line) => line[0] !== sign)} />;
  return <Halves titles={[t("app.activity.before"), t("app.activity.after")]} before={without("+")} after={without("-")} />;
}

function DiffLines({ lines }: { lines: string[] }) {
  return (
    <pre className="diff">
      {lines.map((line, i) => {
        // Between two places of the same note; the first needs no mark.
        if (line.startsWith("@@")) return i === 0 ? null : <span key={i} className="diff-hunk">{"⋯"}</span>;
        const kind = line[0] === "+" ? "add" : line[0] === "-" ? "del" : "ctx";
        return (
          <span key={i} className={`diff-${kind}`}>
            {line.slice(1) || " "}
          </span>
        );
      })}
    </pre>
  );
}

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
        <span className="change-time">{when}</span>
        <span className="inked change-text" style={inkStyle(who, change.client)}>
          <span>
            {change.subject}
            {change.sensitive && <span className="tag tag-warning">{t("app.history.sensitive")}</span>}
          </span>
        </span>
        <span className="change-who">{who}</span>
        <ChevronDown size={16} aria-hidden />
      </button>
      {open && <ChangeBody sha={change.sha} actions={actions} />}
    </li>
  );
}

function ChangeBody({ sha, actions }: { sha: string; actions?: (detail: CommitDetail) => ReactNode }) {
  const t = useT();
  const detail = useApi("GET /api/commit", { sha });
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
