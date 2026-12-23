import { useEffect, useState } from "react";
import { memoryChanged, type PendingProposal, request, useMutation } from "../../api/index.ts";
import { Dialog } from "../../components/dialog.tsx";
import { Button } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { pressed } from "../../keys.ts";
import { toast } from "../../toast.ts";
import { dropDecided } from "./drop-decided.ts";

/** Discarding asks why: the reason reaches every assistant, so they stop proposing it. */
export function DiscardDialog({ proposal, onClose }: { proposal: PendingProposal | null; onClose: () => void }) {
  const t = useT();
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (proposal) setReason("");
  }, [proposal]);

  const discard = useMutation((id: string) => request("POST /api/proposals/discard", { body: { id, reason: reason.trim() || undefined } }), {
    changes: "memory",
    done(_, id) {
      toast(t("app.proposals.discarded"));
      dropDecided(id);
      onClose();
    },
    failed(error) {
      toast(error.message, "danger");
      // It may have been decided elsewhere: the page looks again.
      memoryChanged();
    },
  });
  const confirm = () => {
    if (proposal) void discard.run(proposal.id);
  };

  return (
    <Dialog
      open={proposal !== null}
      onClose={onClose}
      title={t("app.proposals.discardTitle")}
      footer={
        <>
          <Button kind="ghost" onClick={onClose}>
            {t("app.common.cancel")}
          </Button>
          <Button kind="primary" busy={discard.busy} onClick={confirm}>
            {t("app.proposals.discard")}
          </Button>
        </>
      }
    >
      <form
        className="form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          confirm();
        }}
      >
        <label className="field">
          <span>{t("app.proposals.discardReason")}</span>
          <textarea
            className="input"
            rows={3}
            maxLength={200}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onKeyDown={(e) => {
              if (pressed(e, "Enter") && !e.shiftKey) {
                e.preventDefault();
                confirm();
              }
            }}
            autoFocus
          />
        </label>
        <p className="muted small">{t("app.proposals.discardHelp")}</p>
      </form>
    </Dialog>
  );
}
