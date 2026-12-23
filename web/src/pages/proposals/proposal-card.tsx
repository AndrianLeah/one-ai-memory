import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { memoryChanged, type PendingProposal, request, useMutation } from "../../api/index.ts";
import { AssistantBadge } from "../../assistants.tsx";
import { useSensitiveGuard } from "../../components/sensitive.tsx";
import { Button, Kbd, withNodes } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { approvalOf, type Choice, NO_CHOICE, proposalView } from "../../memory/proposal.ts";
import { toast } from "../../toast.ts";
import { dropDecided } from "./drop-decided.ts";
import { Preview } from "./preview.tsx";
import { actionOf, proposalDate } from "./words.ts";

/** The open proposal: what it asks for, how the note will look, and the decision. */
export function ProposalCard({
  proposal,
  onDiscard,
  paused,
  focus,
}: {
  proposal: PendingProposal;
  onDiscard: () => void;
  paused: boolean;
  /** Take the focus when it appears: the owner opened it, or decided the one before. */
  focus: boolean;
}) {
  const t = useT();
  const card = useRef<HTMLElement>(null);
  const headId = useId();
  useEffect(() => {
    if (focus) card.current?.focus({ preventScroll: true });
  }, [focus]);
  // Only what the owner chose is kept: the rest follows the proposal as it was last read.
  const [choice, setChoice] = useState<Choice>(NO_CHOICE);
  const choose = (chosen: Partial<Choice>) => setChoice((before) => ({ ...before, ...chosen }));
  const [editing, setEditing] = useState(false);
  const guard = useSensitiveGuard();
  const view = proposalView(proposal, choice);
  const { kind, match, gone, line } = view;

  const approval = useMutation(
    () => guard.run((allowSensitive) => request("POST /api/proposals/approve", { body: { ...approvalOf(proposal, view), allowSensitive } })),
    {
      changes: "memory",
      done() {
        const key = kind === "add" ? "app.proposals.ruleAdded" : kind === "change" ? "app.proposals.ruleChanged" : "app.proposals.ruleRemoved";
        toast(t(key, { target: proposal.target }), "success");
        dropDecided(proposal.id);
      },
      failed(error) {
        toast(error.message, "danger");
        // The note or the proposal may be another by now: the page looks again.
        memoryChanged();
      },
    },
  );
  const { busy } = approval;
  const canApprove = !busy && view.canApprove;
  const approve = () => {
    if (canApprove) void approval.run();
  };

  // One-key shortcuts only while focus is inside this proposal (WCAG 2.1.4): a key pressed
  // elsewhere on the page, or by speech input, never decides a proposal.
  const approveKey = t("app.proposals.key.approve");
  const discardKey = t("app.proposals.key.discard");
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (paused || editing || busy || event.ctrlKey || event.metaKey || event.altKey || document.querySelector("dialog[open]")) return;
    if (target.closest("input, textarea, select, [contenteditable]")) return;
    const key = event.key.toLowerCase();
    if (key === approveKey) {
      event.preventDefault();
      approve();
    } else if (key === discardKey) {
      event.preventDefault();
      onDiscard();
    }
  };

  const added = (
    <li className="preview-added">
      <span aria-hidden>+</span>
      {editing ? (
        <textarea className="input" value={line} onChange={(e) => choose({ wording: e.target.value })} rows={2} aria-label={t("app.proposals.ruleText")} autoFocus />
      ) : (
        <span>{line}</span>
      )}
    </li>
  );

  return (
    <article ref={card} className="card proposal-card" tabIndex={-1} aria-labelledby={headId} onKeyDown={onKeyDown}>
      <header className="proposal-head" id={headId}>
        <AssistantBadge name={proposal.author} size={32} />
        <span>
          <strong>{proposal.author}</strong> <span className="muted">{actionOf(kind, proposal.target)}</span>
        </span>
        <span className="muted small proposal-date">{proposalDate(proposal.date)}</span>
      </header>
      <blockquote className={`proposal-quote${kind === "remove" ? " proposal-quote-removed" : ""}`}>“{kind === "remove" && match ? match.text : proposal.rule}”</blockquote>
      {(proposal.when || proposal.why) && (
        <p className="tags">
          {proposal.when && kind !== "remove" && <span className="tag">{t("app.markdown.when", { value: proposal.when })}</span>}
          {proposal.why && <span className="tag">{t("app.markdown.why", { value: proposal.why })}</span>}
        </p>
      )}

      {kind === "add" && proposal.similar && (
        <div className="proposal-hint">
          <span>{t("app.proposals.similar", { n: proposal.similar.n, rule: proposal.similar.text })}</span>
          <Button kind="secondary" onClick={() => choose({ kind: "change" })}>
            {t("app.proposals.changeInstead", { n: proposal.similar.n })}
          </Button>
        </div>
      )}
      {gone && (
        <div className="proposal-hint">
          <span>{t(kind === "change" ? "app.proposals.goneChange" : "app.proposals.goneRemove", { target: proposal.target })}</span>
          {kind === "change" && (
            <Button kind="secondary" onClick={() => choose({ kind: "add" })}>
              {t("app.proposals.addInstead")}
            </Button>
          )}
        </div>
      )}

      {!gone && <Preview proposal={proposal} view={view} added={added} onGroup={(group) => choose({ group })} />}

      {proposal.body && (
        <details className="proposal-source">
          <summary>{t("app.proposals.original")}</summary>
          <pre>{proposal.body}</pre>
        </details>
      )}
      <footer className="proposal-foot">
        <span className="muted small shortcut-hint">
          {withNodes(t("app.proposals.shortcuts"), { approve: <Kbd>{approveKey.toUpperCase()}</Kbd>, discard: <Kbd>{discardKey.toUpperCase()}</Kbd> })}
        </span>
        <div className="proposal-buttons">
          <Button kind="ghost" onClick={onDiscard} disabled={busy}>
            {t("app.proposals.discard")}
          </Button>
          {kind !== "remove" && (
            <Button kind="secondary" onClick={() => setEditing(!editing)} disabled={busy || gone}>
              {editing ? t("app.common.done") : t("app.common.edit")}
            </Button>
          )}
          <Button kind="primary" onClick={approve} busy={busy} disabled={!canApprove}>
            {t("app.proposals.approve")}
          </Button>
        </div>
      </footer>
      {guard.dialog}
    </article>
  );
}
