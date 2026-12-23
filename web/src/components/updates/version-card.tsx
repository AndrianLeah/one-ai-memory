/** The "Version" card in Settings: what runs, what is new, and how this installation updates. */

import { ArrowRight, ArrowUpRight, RefreshCw, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { compareVersions } from "../../../../src/release-format.ts";
import { checkVersion, refreshVersion, useMutation, type VersionStatus } from "../../api/index.ts";
import { useT } from "../../i18n/index.ts";
import { repoName, repoUrl } from "../../outside.ts";
import { ago } from "../../time.ts";
import { toast } from "../../toast.ts";
import { useProgress, useVersion } from "../../version.ts";
import { Credits } from "../credits.tsx";
import { Dialog } from "../dialog.tsx";
import { Button, ErrorNote, Loading, NewTabLink, Tag, withNodes } from "../ui.tsx";
import { UpdateDialog } from "./update-dialog.tsx";
import { UpdateProgress } from "./update-progress.tsx";
import { EnableSteps, ManualNotes, TerminalSteps } from "./ways.tsx";
import { WhatsNewDialog } from "./whats-new.tsx";

/** `appName`: the GitHub App's name, to name it in the one-time step (null in manual mode). */
export function VersionCard({ appName }: { appName: string | null }) {
  const t = useT();
  const version = useVersion();
  const status = version.data;
  const progress = useProgress(status);
  const [whatsNew, setWhatsNew] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [enabling, setEnabling] = useState(false);
  const mode = status?.updates.mode;

  // The one-time step happens in another tab (GitHub's settings, then the app again there):
  // coming back to this one, ask whether the copy is linked now.
  useEffect(() => {
    if (mode !== "enable") return;
    let last = 0;
    const look = () => {
      if (document.hidden || Date.now() - last < 5000) return;
      last = Date.now();
      refreshVersion().catch(() => undefined);
    };
    window.addEventListener("focus", look);
    document.addEventListener("visibilitychange", look);
    return () => {
      window.removeEventListener("focus", look);
      document.removeEventListener("visibilitychange", look);
    };
  }, [mode]);

  const check = useMutation(checkVersion, {
    done: (fresh) => {
      if (fresh.checkFailed) toast(t("app.version.checkFailedText"), "danger");
      else if (!fresh.behind) toast(t("app.version.nothingNew"), "success");
    },
  });

  if (!status) {
    return (
      <section className="card settings-card" aria-labelledby="version-title">
        <h2 className="card-title" id="version-title">
          {t("app.version.title")}
        </h2>
        {version.error ? <ErrorNote error={version.error} onRetry={version.reload} /> : <Loading />}
      </section>
    );
  }

  const target = status.releases[0] ?? null;
  // Steps by hand in any newer release: no one-click update past it (oldest first, in the order to follow).
  const manual = status.releases.filter((release) => release.manual).reverse();
  const canUpdate = status.updates.mode === "app" && !!target && manual.length === 0;
  const repo = repoName(status.updates.repo);
  const updating = !!progress && compareVersions(status.current, progress.target) < 0;

  let summary: string | null = null;
  if (!progress) {
    if (status.behind && status.latest) {
      summary = status.security ? t("app.version.availableSecurity", { version: status.latest }) : t("app.version.available", { version: status.latest });
    } else {
      summary = status.checkFailed ? t("app.version.checkFailedText") : t("app.version.upToDate");
    }
  }

  return (
    <section className="card settings-card" aria-labelledby="version-title">
      <div className="card-title-row">
        <h2 className="card-title" id="version-title">
          {t("app.version.title")}
        </h2>
        <StateTag status={status} updating={updating} />
      </div>
      {summary && <p className="muted">{summary}</p>}
      <dl className="facts">
        <div>
          <dt>{t("app.version.installed")}</dt>
          <dd className="mono">{status.current}</dd>
        </div>
        {status.latest && (
          <div>
            <dt>{t("app.version.latest")}</dt>
            <dd>
              <span className="mono">{status.latest}</span>
              {status.releases.length > 0 && (
                <button type="button" className="link-button" onClick={() => setWhatsNew(true)}>
                  {t("app.version.whatsNew")} <ArrowRight size={15} aria-hidden />
                </button>
              )}
            </dd>
          </div>
        )}
        <div>
          <dt>{t("app.version.updates")}</dt>
          <dd>
            {status.updates.mode === "app" &&
              (repo
                ? withNodes(t("app.version.mode.appRepo"), {
                    repo: (
                      <NewTabLink href={repoUrl(repo)} className="mono small">
                        {repo} <ArrowUpRight size={13} aria-hidden />
                      </NewTabLink>
                    ),
                  })
                : t("app.version.mode.app"))}
            {status.updates.mode === "enable" && (
              <>
                {t("app.version.mode.enable")}
                {!status.behind && (
                  <button type="button" className="link-button" onClick={() => setEnabling(true)}>
                    {t("app.version.mode.enableHow")} <ArrowRight size={15} aria-hidden />
                  </button>
                )}
              </>
            )}
            {status.updates.mode === "terminal" && (
              <>
                {t("app.version.mode.terminal")}
                {!status.behind && <code className="version-code">npm run update</code>}
              </>
            )}
          </dd>
        </div>
        <div>
          <dt>{t("app.version.lastCheck")}</dt>
          <dd>
            {status.checkFailed ? (
              <Tag tone="warning">{t("app.version.checkFailed")}</Tag>
            ) : (
              <span>{status.checkedAt ? ago(status.checkedAt) : t("app.version.never")}</span>
            )}
            {!progress && (
              <button type="button" className="link-button" onClick={() => void check.run()} disabled={check.busy} aria-busy={check.busy || undefined}>
                <RefreshCw size={14} aria-hidden /> {check.busy ? t("app.version.checking") : t("app.version.checkNow")}
              </button>
            )}
          </dd>
        </div>
      </dl>

      {progress ? (
        <UpdateProgress progress={progress} status={status} reload={version.reload} />
      ) : (
        status.behind &&
        target && (
          <>
            {manual.length > 0 && <ManualNotes releases={manual} oneClick={status.updates.mode !== "terminal"} />}
            {canUpdate && (
              <div className="version-action">
                <Button kind="primary" onClick={() => setConfirming(true)}>
                  {t("app.update.button", { version: target.version })}
                </Button>
                <p className="muted small">{t("app.update.hint")}</p>
              </div>
            )}
            {status.updates.mode === "enable" && manual.length === 0 && (
              <div className="version-box">
                <h3 className="version-box-title">{t("app.update.enable.title")}</h3>
                <EnableSteps status={status} appName={appName} />
              </div>
            )}
            {status.updates.mode === "terminal" && <TerminalSteps />}
          </>
        )
      )}

      <WhatsNewDialog
        open={whatsNew}
        onClose={() => setWhatsNew(false)}
        releases={status.releases}
        onUpdate={
          canUpdate && !progress && target
            ? () => {
                setWhatsNew(false);
                setConfirming(true);
              }
            : null
        }
        target={target}
      />
      <Credits />
      {target && <UpdateDialog open={confirming} onClose={() => setConfirming(false)} status={status} target={target} />}
      <Dialog
        open={enabling}
        onClose={() => setEnabling(false)}
        title={t("app.update.enable.title")}
        footer={
          <Button kind="secondary" onClick={() => setEnabling(false)}>
            {t("app.common.close")}
          </Button>
        }
      >
        <EnableSteps status={status} appName={appName} />
      </Dialog>
    </section>
  );
}

function StateTag({ status, updating }: { status: VersionStatus; updating: boolean }) {
  const t = useT();
  if (updating) return <Tag tone="accent">{t("app.version.tag.updating")}</Tag>;
  if (status.behind && status.latest) {
    return status.security ? (
      <Tag tone="warning">
        <ShieldAlert size={14} aria-hidden /> {t("app.version.tag.security")}
      </Tag>
    ) : (
      <Tag tone="accent">{t("app.version.tag.available", { version: status.latest })}</Tag>
    );
  }
  if (status.checkFailed) return null;
  return <Tag tone="success">{t("app.version.tag.upToDate")}</Tag>;
}
