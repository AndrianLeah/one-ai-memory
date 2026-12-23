/** A note's changes, newest first: each opens to show what it did, and the note can go back to any of them. */

import { useEffect, useState } from "react";
import { type Change, type MemoryFile, request, useMutation } from "../../api/index.ts";
import { ChangeRow } from "../../components/changes.tsx";
import { Dialog } from "../../components/dialog.tsx";
import { Button } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { dayAndTime } from "../../time.ts";
import { toast } from "../../toast.ts";

export function HistoryDialog({
  open,
  onClose,
  commits,
  title,
  file,
}: {
  open: boolean;
  onClose: () => void;
  commits: Change[];
  title: string;
  file: MemoryFile | undefined;
}) {
  const t = useT();
  const [openSha, setOpenSha] = useState<string | null>(null);
  /** Asked twice: the change whose button was pressed once. */
  const [confirming, setConfirming] = useState<string | null>(null);
  useEffect(() => {
    if (open) return;
    setOpenSha(null);
    setConfirming(null);
  }, [open]);

  const restore = useMutation(({ path, version }: MemoryFile, sha: string) => request("POST /api/restore", { body: { path, sha, version } }), {
    changes: "memory",
    done() {
      toast(t("app.history.restored"), "success");
      onClose();
    },
    failed(error) {
      toast(error.message, "danger");
      setConfirming(null);
    },
  });

  return (
    <Dialog open={open} onClose={onClose} title={t("app.history.title", { title })} wide>
      <ul className="changes">
        {commits.map((change, i) => (
          <ChangeRow
            key={change.sha}
            change={change}
            when={dayAndTime(change.date)}
            open={openSha === change.sha}
            onToggle={() => setOpenSha(openSha === change.sha ? null : change.sha)}
            actions={
              i === 0 || !file
                ? undefined
                : () => (
                    <Button kind="secondary" busy={restore.busy} onClick={() => (confirming === change.sha ? void restore.run(file, change.sha) : setConfirming(change.sha))}>
                      {confirming === change.sha ? t("app.history.restoreConfirm") : t("app.history.restore")}
                    </Button>
                  )
            }
          />
        ))}
      </ul>
    </Dialog>
  );
}
