import { useEffect, useState } from "react";
import { request, useMutation } from "../../api/index.ts";
import { Dialog } from "../../components/dialog.tsx";
import { Button } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { importedText } from "../../memory/proposal.ts";
import { toast } from "../../toast.ts";

const SOURCES = ["ChatGPT", "Claude", "Gemini", "Copilot"];

/** Memories pasted from another assistant become proposals for context.md, reviewed here one by one. */
export function ImportDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const [source, setSource] = useState(SOURCES[0]!);
  const [text, setText] = useState("");
  useEffect(() => {
    if (open) setText("");
  }, [open]);

  const send = useMutation(() => request("POST /api/import", { body: { source, text } }), {
    changes: "memory",
    done(result) {
      toast(importedText(result), result.added ? "success" : undefined);
      onDone();
      onClose();
    },
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("app.import.title")}
      footer={
        <>
          <Button kind="ghost" onClick={onClose}>
            {t("app.common.cancel")}
          </Button>
          <Button kind="primary" busy={send.busy} disabled={!text.trim()} onClick={() => void send.run()}>
            {t("app.import.confirm")}
          </Button>
        </>
      }
    >
      <div className="form-stack">
        <label className="field">
          <span>{t("app.import.from")}</span>
          <select className="input" value={source} onChange={(e) => setSource(e.target.value)}>
            {SOURCES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
            <option value={t("app.import.other")}>{t("app.import.other")}</option>
          </select>
        </label>
        <label className="field">
          <span>{t("app.import.memories")}</span>
          <textarea className="input mono" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <p className="muted small">{t("app.import.help")}</p>
      </div>
    </Dialog>
  );
}
