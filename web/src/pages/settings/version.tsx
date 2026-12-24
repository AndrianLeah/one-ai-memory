/** The "Version" section of Settings: what is new, what runs, and how this installation updates. */

import { ArrowUpRight } from "lucide-react";
import { useEffect, useState } from "react";
import { compareVersions } from "../../../../src/release-format.ts";
import { checkVersion, refreshVersion, useMutation, type VersionStatus } from "../../api/index.ts";
import { Dialog } from "../../components/dialog.tsx";
import { Button, ErrorNote, Loading, NewTabLink, Tag, withNodes } from "../../components/ui.tsx";
import { UpdateDialog } from "../../components/updates/update-dialog.tsx";
import { UpdateProgress } from "../../components/updates/update-progress.tsx";
import { EnableSteps, ManualNotes, TerminalSteps } from "../../components/updates/ways.tsx";
import { WhatsNewDialog } from "../../components/updates/whats-new.tsx";
import { useT } from "../../i18n/index.ts";
import { repoName, repoUrl } from "../../outside.ts";
import { ago } from "../../time.ts";
import { toast } from "../../toast.ts";
import { useProgress, useVersion } from "../../version.ts";
import { Setting, SettingsSection } from "./section.tsx";

/** `appName`: the GitHub App's name, to name it in the one-time step (null in manual mode). */
export function Version({ appName }: { appName: string | null }) {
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
      <SettingsSection title={t("app.version.title")} drawing="sprout">
        {version.error ? <ErrorNote error={version.error} onRetry={version.reload} /> : <Loading />}
      </SettingsSection>
    );
  }

  const target = status.releases[0] ?? null;
  // Steps by hand in any newer release: no one-click update past it (oldest first, in the order to follow).
  const manual = status.releases.filter((release) => release.manual).reverse();
  const canUpdate = mode === "app" && !!target && manual.length === 0;
  const news = status.behind && status.latest && !progress ? status.latest : null;
  const updating = !!progress && compareVersions(status.current, progress.target) < 0;

  return (
    <SettingsSection title={t("app.version.title")} drawing="sprout">
      {news && (
        <Setting
          stack
          title={
            <>
              {t("app.version.ready", { version: news })} {status.security && <Tag tone="warning">{t("app.version.tag.security")}</Tag>}
            </>
          }
          text={
            <>
              <p>{status.security ? t("app.version.availableSecurity", { version: news }) : t("app.update.hint")}</p>
              {target && manual.length > 0 && <ManualNotes releases={manual} oneClick={mode !== "terminal"} />}
              {target && mode === "enable" && manual.length === 0 && (
                <>
                  <h4>{t("app.update.enable.title")}</h4>
                  <EnableSteps status={status} appName={appName} />
                </>
              )}
              {target && mode === "terminal" && <TerminalSteps />}
            </>
          }
        >
          {status.releases.length > 0 && (
            <button type="button" className="link-button" onClick={() => setWhatsNew(true)}>
              {t("app.version.whatsNew")}
            </button>
          )}
          {canUpdate && <Button onClick={() => setConfirming(true)}>{t("app.version.update")}</Button>}
        </Setting>
      )}
      {progress && (
        <div className="setting">
          <UpdateProgress progress={progress} status={status} reload={version.reload} />
        </div>
      )}
      <Setting
        title={t("app.version.have", { version: status.current })}
        text={
          <p>
            {updating
              ? t("app.version.tag.updating")
              : status.checkFailed
                ? t("app.version.checkFailedText")
                : [!status.behind && t("app.version.upToDate"), status.checkedAt && t("app.version.checked", { when: ago(status.checkedAt) })].filter(Boolean).join(" ")}
          </p>
        }
      >
        {!progress && (
          <button type="button" className="link-button" onClick={() => void check.run()} disabled={check.busy} aria-busy={check.busy || undefined}>
            {check.busy ? t("app.version.checking") : t("app.version.checkNow")}
          </button>
        )}
      </Setting>
      {mode === "enable" && !status.behind && (
        <Setting title={t("app.version.oneClick")} text={<p>{t("app.version.mode.enable")}</p>}>
          <button type="button" className="link-button" onClick={() => setEnabling(true)}>
            {t("app.version.mode.enableHow")}
          </button>
        </Setting>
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
    </SettingsSection>
  );
}

/** How this copy gets its updates: a row among the technical details. */
export function VersionFacts({ status }: { status: VersionStatus }) {
  const t = useT();
  const repo = repoName(status.updates.repo);
  return (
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
        {status.updates.mode === "enable" && t("app.version.mode.enable")}
        {status.updates.mode === "terminal" && (
          <>
            {t("app.version.mode.terminal")} <code className="version-code">npm run update</code>
          </>
        )}
      </dd>
    </div>
  );
}
