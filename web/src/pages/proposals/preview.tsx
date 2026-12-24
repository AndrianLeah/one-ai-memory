/** How the note will look: the section the line is in, or goes in, with what the proposal does to it. */

import type { ReactNode } from "react";
import { Halves } from "../../components/changes.tsx";
import type { PendingProposal } from "../../api/index.ts";
import { tn, useT } from "../../i18n/index.ts";
import type { ProposalView } from "../../memory/proposal.ts";

/** One line of the preview: its rule number (or a bullet), and how the proposal touches it. */
function PreviewLine({ n, text, mark }: { n: number | null; text: string; mark?: "removed" }) {
  return (
    <li className={mark === "removed" ? "preview-removed" : undefined}>
      <span className="preview-n" aria-hidden>
        {mark === "removed" ? "−" : (n ?? "•")}
      </span>
      <span>{text}</span>
    </li>
  );
}

export function Preview({
  proposal,
  view,
  wording,
  onGroup,
}: {
  proposal: PendingProposal;
  view: ProposalView;
  /** The new line, as the card shows or edits it. */
  wording: ReactNode;
  onGroup: (group: string | null) => void;
}) {
  const t = useT();
  const { kind, match, group, items } = view;
  const under = kind === "remove" ? (match?.under ?? 0) : 0;
  return (
    <div className="preview">
      <p className="eyebrow">
        {t("app.proposals.preview", { target: proposal.target })}
        {match && ` › ${match.path}`}
      </p>
      {kind === "add" && proposal.groups.length > 0 && (
        <label className="preview-group">
          <span>{t("app.proposals.goesIn")}</span>
          {/* "" stands for the section that will be made, which is not among the note's. */}
          <select className="input input-compact" value={group ?? ""} onChange={(e) => onGroup(e.target.value || null)}>
            {view.sections.map((path) => (
              <option key={path ?? ""} value={path ?? ""}>
                {path ?? proposal.section}
              </option>
            ))}
          </select>
        </label>
      )}
      {kind === "change" ? (
        <Halves before={match?.text} titles={[t("app.proposals.now"), t("app.proposals.then")]} after={wording} />
      ) : (
        <ul className="preview-rules">
          {items.map((item, i) => (
            <PreviewLine key={i} n={item.n} text={item.text} mark={item.removed ? "removed" : undefined} />
          ))}
          {kind === "add" && (
            <li className="preview-added">
              <span aria-hidden>+</span>
              {wording}
            </li>
          )}
        </ul>
      )}
      {under > 0 && <p className="muted small">{tn("app.proposals.under", under)}</p>}
      {kind === "add" && !proposal.groups.some((one) => one.path === group) && (
        <p className="muted small">{t("app.proposals.firstRule", { section: proposal.section })}</p>
      )}
    </div>
  );
}
