import { useId } from "react";
import type { PendingProposal } from "../../api/index.ts";
import { AssistantBadge } from "../../assistants.tsx";
import { Button } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { actionOf, proposalDate } from "./words.ts";

/** A pending proposal that is not open: enough to tell it from the others, and to discard it without opening. */
export function ProposalRow({ proposal, onOpen, onDiscard }: { proposal: PendingProposal; onOpen: () => void; onDiscard: () => void }) {
  const t = useT();
  const gone = proposal.kind !== "add" && !proposal.match;
  // The buttons say only "Discard" and "Open": the rule they act on describes them.
  const quoteId = useId();
  return (
    <article className="card proposal-row" aria-labelledby={quoteId}>
      <AssistantBadge name={proposal.author} size={32} />
      <div className="proposal-row-text">
        <p id={quoteId} className={`proposal-row-quote${proposal.kind === "remove" ? " proposal-quote-removed" : ""}`}>
          “{proposal.rule}”
        </p>
        <p className={`small ${gone ? "warning-text" : "muted"}`}>
          {proposal.author} · {proposal.kind === "add" ? proposalDate(proposal.date) : `${actionOf(proposal.kind, proposal.target)} · ${proposalDate(proposal.date)}`}
          {gone
            ? ` · ${t(proposal.kind === "change" ? "app.proposals.goneChange" : "app.proposals.goneRemove", { target: proposal.target })}`
            : proposal.when && ` · ${t("app.markdown.when", { value: proposal.when })}`}
        </p>
      </div>
      <Button kind="ghost" onClick={onDiscard} aria-describedby={quoteId}>
        {t("app.proposals.discard")}
      </Button>
      <Button kind="secondary" onClick={onOpen} aria-describedby={quoteId}>
        {t("app.proposals.open")}
      </Button>
    </article>
  );
}
