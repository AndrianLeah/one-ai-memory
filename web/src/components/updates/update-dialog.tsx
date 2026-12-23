/** One click: what an update changes and what it keeps, then it starts. */

import { ArrowUpRight } from "lucide-react";
import { useEffect, useState } from "react";
import { type Release, request, useMutation, type VersionStatus } from "../../api/index.ts";
import { useT } from "../../i18n/index.ts";
import { dashboardUrl, repoName, repoUrl } from "../../outside.ts";
import { trackUpdate } from "../../version.ts";
import { Dialog } from "../dialog.tsx";
import { Button, NewTabLink, withNodes } from "../ui.tsx";

export function UpdateDialog({ open, onClose, status, target }: { open: boolean; onClose: () => void; status: VersionStatus; target: Release }) {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [alreadyThere, setAlreadyThere] = useState(false);
  const repo = repoName(status.updates.repo);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setAlreadyThere(false);
  }, [open]);

  // Writes that release into the owner's copy of the project; Cloudflare then publishes it.
  const update = useMutation(() => request("POST /api/update", { body: { version: target.version } }), {
    changes: ["GET /api/version"],
    failed: (caught) => setError(caught.message),
    done: (result) => {
      if (result.upToDate) return setAlreadyThere(true);
      trackUpdate({ target: result.target, commit: result.commit, since: Date.now() });
      onClose();
    },
  });
  const start = () => {
    setError(null);
    void update.run();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      busy={update.busy}
      title={t("app.update.confirm.title", { version: target.version })}
      footer={
        alreadyThere ? (
          <Button kind="primary" onClick={onClose}>
            {t("app.common.done")}
          </Button>
        ) : (
          <>
            <Button kind="secondary" onClick={onClose} disabled={update.busy}>
              {t("app.common.cancel")}
            </Button>
            <Button kind="primary" busy={update.busy} onClick={start}>
              {t("app.update.confirm.start")}
            </Button>
          </>
        )
      }
    >
      {alreadyThere ? (
        <div className="warning-note version-note">
          <p>{t("app.update.alreadyThere", { worker: status.updates.worker ?? t("app.update.yourWorker") })}</p>
          <NewTabLink href={dashboardUrl(status.updates.worker)}>
            {t("app.update.progress.dashboard")} <ArrowUpRight size={14} aria-hidden />
          </NewTabLink>
        </div>
      ) : (
        <>
          <p>
            {repo
              ? withNodes(t("app.update.confirm.text"), {
                  repo: (
                    <NewTabLink href={repoUrl(repo)} className="mono">
                      {repo}
                    </NewTabLink>
                  ),
                })
              : t("app.update.confirm.textNoRepo")}
          </p>
          <ul className="update-facts">
            <li>
              <span>
                <strong>{t("app.update.confirm.changesLabel")}</strong>{" "}
                {t("app.update.confirm.changes", { current: status.current, target: target.version })}
              </span>
            </li>
            <li>
              <span>
                <strong>{t("app.update.confirm.keptLabel")}</strong> {t("app.update.confirm.kept")}
              </span>
            </li>
          </ul>
          <p className="muted small">{t("app.update.confirm.replaced")}</p>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </>
      )}
    </Dialog>
  );
}
