import { useEffect, useState } from "react";
import type { PendingProposal } from "../../api/index.ts";
import { withNodes } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { DiscardDialog } from "./discard-dialog.tsx";
import { ProposalCard } from "./proposal-card.tsx";
import { ProposalRow } from "./proposal-row.tsx";

/** The proposals waiting for the owner: one open as a card, the others as rows. */
export function PendingList({ pending, proposalsFile }: { pending: PendingProposal[]; proposalsFile: string }) {
  const t = useT();
  const [openId, setOpenId] = useState<string | null>(pending[0]?.id ?? null);
  const [discarding, setDiscarding] = useState<PendingProposal | null>(null);
  // Focus moves to the proposal that opens after the owner acts (Open, or deciding the one before),
  // not on arrival: its keyboard shortcuts work while focus is inside it.
  const [focusOpen, setFocusOpen] = useState(false);
  useEffect(() => {
    if (pending.some((p) => p.id === openId)) return;
    setOpenId(pending[0]?.id ?? null);
    if (openId !== null) setFocusOpen(true);
  }, [pending, openId]);

  if (pending.length === 0) {
    return (
      <section className="card empty-card">
        <h2 className="card-title">{t("app.proposals.emptyTitle")}</h2>
        <p className="muted">{withNodes(t("app.proposals.emptyText"), { file: <span className="mono">{proposalsFile}</span> })}</p>
      </section>
    );
  }
  return (
    <>
      {pending.map((proposal) =>
        proposal.id === openId ? (
          <ProposalCard
            key={proposal.id}
            proposal={proposal}
            onDiscard={() => setDiscarding(proposal)}
            paused={discarding !== null}
            focus={focusOpen}
          />
        ) : (
          <ProposalRow
            key={proposal.id}
            proposal={proposal}
            onOpen={() => {
              setOpenId(proposal.id);
              setFocusOpen(true);
            }}
            onDiscard={() => setDiscarding(proposal)}
          />
        ),
      )}
      <DiscardDialog proposal={discarding} onClose={() => setDiscarding(null)} />
    </>
  );
}
