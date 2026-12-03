/**
 * New versions and one-click updates: the "Version" card in Settings, its dialogs, the
 * security banner shown on every page, and what happens when GitHub sends the owner back
 * after adding their copy of the project to the GitHub App. Logic lives in version.ts.
 */

import { ArrowRight, ArrowUpRight, Check, CircleCheck, RefreshCw, ShieldAlert, X } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import {
  checkVersion,
  invalidate,
  recheckInstallation,
  refreshVersion,
  type Release,
  type SetupError,
  type SetupStatus,
  startUpdate,
  VERSION_URL,
  type VersionStatus,
} from "../api.ts";
import { type MessageKey, t as translate, useT } from "../i18n/index.ts";
import { Snippet } from "../pages/connect.tsx";
import { dropParams, hrefOf, navigate, onLinkClick, useRoute } from "../router.ts";
import { ago, longDate } from "../time.ts";
import {
  commitUrl,
  compareVersions,
  dismissSecurityBanner,
  githubUrl,
  installationIdOf,
  newlyUpdated,
  type Progress,
  repoName,
  trackUpdate,
  useDismissedSecurity,
  useProgress,
  useVersion,
} from "../version.ts";
import { Credits } from "./credits.tsx";
import { Button, Dialog, ErrorNote, IconButton, Loading, Tag, toast, withNodes } from "./ui.tsx";

/** GitHub's list of the owner's app installations, when the server gives no direct link. */
const INSTALLATIONS_URL = "https://github.com/settings/installations";
/** Asks every 10 s at first, every minute once it's slow, and stops after an hour (a forgotten tab costs little). */
const POLL_MS = 10_000;
const POLL_SLOW_MS = 60_000;
const SLOW_MS = 10 * 60_000;
const GIVE_UP_MS = 60 * 60_000;
const RELOAD_DELAY_MS = 2000;

/** Where a slow update sends the owner: the Worker's deployments in Cloudflare's dashboard (each build and its log). */
function dashboardUrl(worker: string | null): string {
  return worker && /^[A-Za-z0-9][A-Za-z0-9_-]{0,62}$/.test(worker)
    ? `https://dash.cloudflare.com/?to=/:account/workers/services/view/${encodeURIComponent(worker)}/production/deployments`
    : "https://dash.cloudflare.com";
}

// ---- the Version card (Settings) -------------------------------------------------------------

/** `appName`: the GitHub App's name, to name it in the one-time step (null in manual mode). */
export function VersionCard({ appName }: { appName: string | null }) {
  const t = useT();
  const version = useVersion();
  const status = version.data;
  const progress = useProgress(status);
  const [whatsNew, setWhatsNew] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [enabling, setEnabling] = useState(false);
  const [checking, setChecking] = useState(false);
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

  const checkNow = async () => {
    setChecking(true);
    try {
      const fresh = await checkVersion();
      if (fresh.checkFailed) toast(t("app.version.checkFailedText"), "danger");
      else if (!fresh.behind) toast(t("app.version.nothingNew"), "success");
    } catch (error) {
      toast((error as Error).message, "danger");
    } finally {
      setChecking(false);
    }
  };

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
                      <NewTabLink href={`https://github.com/${repo}`} className="mono small">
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
              <button type="button" className="link-button" onClick={checkNow} disabled={checking} aria-busy={checking || undefined}>
                <RefreshCw size={14} aria-hidden /> {checking ? t("app.version.checking") : t("app.version.checkNow")}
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

/** A release day (YYYY-MM-DD) in the interface language, read as a local date. */
function releaseDay(date: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? longDate(`${date}T12:00:00`) : date;
}

function NewTabLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  const t = useT();
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
      <span className="sr-only"> {t("app.common.newTab")}</span>
    </a>
  );
}

// ---- what's new ------------------------------------------------------------------------------

function WhatsNewDialog({
  open,
  onClose,
  releases,
  onUpdate,
  target,
}: {
  open: boolean;
  onClose: () => void;
  releases: Release[];
  onUpdate: (() => void) | null;
  target: Release | null;
}) {
  const t = useT();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("app.whatsNew.title")}
      wide
      footer={
        <>
          <Button kind={onUpdate ? "secondary" : "primary"} onClick={onClose}>
            {t("app.common.close")}
          </Button>
          {onUpdate && target && (
            <Button kind="primary" onClick={onUpdate}>
              {t("app.update.button", { version: target.version })}
            </Button>
          )}
        </>
      }
    >
      <div className="releases">
        {releases.map((release) => {
          const url = githubUrl(release.url);
          return (
            <article key={release.version} className="release">
              <header className="release-head">
                <h3 className="release-version">{t("app.whatsNew.version", { version: release.version })}</h3>
                <span className="muted small">{releaseDay(release.date)}</span>
                {release.security && (
                  <Tag tone="warning">
                    <ShieldAlert size={14} aria-hidden /> {t("app.whatsNew.security")}
                  </Tag>
                )}
                {release.manual && <Tag>{t("app.whatsNew.manual")}</Tag>}
              </header>
              {release.notes.length > 0 ? (
                <ul className="release-notes">
                  {release.notes.map((note, i) => (
                    <li key={i}>{note}</li>
                  ))}
                </ul>
              ) : (
                <p className="muted">{t("app.whatsNew.noNotes")}</p>
              )}
              {release.manual && <p className="warning-note">{release.manual}</p>}
              {url && (
                <NewTabLink href={url} className="release-link">
                  {t("app.whatsNew.release")} <ArrowUpRight size={14} aria-hidden />
                </NewTabLink>
              )}
            </article>
          );
        })}
      </div>
    </Dialog>
  );
}

// ---- one click: confirm, then follow the publishing --------------------------------------------

function UpdateDialog({ open, onClose, status, target }: { open: boolean; onClose: () => void; status: VersionStatus; target: Release }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alreadyThere, setAlreadyThere] = useState(false);
  const repo = repoName(status.updates.repo);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setAlreadyThere(false);
  }, [open]);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await startUpdate(target.version);
      if (result.upToDate) {
        setAlreadyThere(true);
      } else {
        trackUpdate({ target: result.target, commit: result.commit, since: Date.now() });
        onClose();
      }
      invalidate(VERSION_URL);
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={busy ? () => undefined : onClose}
      title={t("app.update.confirm.title", { version: target.version })}
      footer={
        alreadyThere ? (
          <Button kind="primary" onClick={onClose}>
            {t("app.common.done")}
          </Button>
        ) : (
          <>
            <Button kind="secondary" onClick={onClose} disabled={busy}>
              {t("app.common.cancel")}
            </Button>
            <Button kind="primary" busy={busy} onClick={run}>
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
                    <NewTabLink href={`https://github.com/${repo}`} className="mono">
                      {repo}
                    </NewTabLink>
                  ),
                })
              : t("app.update.confirm.textNoRepo")}
          </p>
          <ul className="update-facts">
            <li>
              <RefreshCw size={17} aria-hidden />
              <span>
                <strong>{t("app.update.confirm.changesLabel")}</strong>{" "}
                {t("app.update.confirm.changes", { current: status.current, target: target.version })}
              </span>
            </li>
            <li>
              <Check size={17} aria-hidden />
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

/**
 * GitHub has the new version: asks until the Worker runs it, then reloads the page. Every
 * 10 s, every minute once it's slow, never while the tab is hidden (once when it shows
 * again), and not at all after an hour: "Check again" asks once more.
 */
function UpdateProgress({ progress, status, reload }: { progress: Progress; status: VersionStatus; reload: () => void }) {
  const t = useT();
  const done = compareVersions(status.current, progress.target) >= 0;
  const [now, setNow] = useState(() => Date.now());
  const elapsed = now - progress.since;
  const slow = !done && elapsed > SLOW_MS;
  const gaveUp = !done && elapsed > GIVE_UP_MS;
  const every = slow ? POLL_SLOW_MS : POLL_MS;

  useEffect(() => {
    if (done) {
      const timer = window.setTimeout(() => location.reload(), RELOAD_DELAY_MS);
      return () => window.clearTimeout(timer);
    }
    if (gaveUp) return;
    const tick = () => {
      setNow(Date.now());
      if (!document.hidden) reload();
    };
    const timer = window.setInterval(tick, every);
    const onVisible = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [done, gaveUp, every, reload]);

  const checkAgain = () => {
    setNow(Date.now());
    reload();
  };
  const commit = commitUrl(repoName(status.updates.repo), progress.commit);

  return (
    <>
      <div className={`version-progress${done ? " is-done" : ""}`} role="status">
        {done ? (
          <CircleCheck size={20} className="version-progress-icon" aria-hidden />
        ) : (
          <span className="version-dots" aria-hidden>
            <span className="loading-dot" />
            <span className="loading-dot" />
            <span className="loading-dot" />
          </span>
        )}
        <div className="version-progress-text">
          <p className="version-progress-title">
            {done ? t("app.update.progress.done", { version: progress.target }) : t("app.update.progress.title", { version: progress.target })}
          </p>
          <p>{done ? t("app.update.progress.reloading") : t("app.update.progress.text")}</p>
          {!done && commit && progress.commit && (
            <NewTabLink href={commit} className="version-commit mono small">
              {t("app.update.progress.commit", { sha: progress.commit.slice(0, 7) })} <ArrowUpRight size={13} aria-hidden />
            </NewTabLink>
          )}
        </div>
      </div>
      {slow && (
        <div className="warning-note version-note">
          <p>{t("app.update.progress.slow", { worker: status.updates.worker ?? t("app.update.yourWorker"), current: status.current })}</p>
          <NewTabLink href={dashboardUrl(status.updates.worker)}>
            {t("app.update.progress.dashboard")} <ArrowUpRight size={14} aria-hidden />
          </NewTabLink>
          {gaveUp && (
            <p>
              {t("app.update.progress.stopped")}{" "}
              <button type="button" className="link-button" onClick={checkAgain}>
                <RefreshCw size={14} aria-hidden /> {t("app.update.progress.checkAgain")}
              </button>
            </p>
          )}
        </div>
      )}
    </>
  );
}

// ---- the other ways to update ------------------------------------------------------------------

/** Mode "enable": add the copy of the project to the GitHub App, once. */
function EnableSteps({ status, appName }: { status: VersionStatus; appName: string | null }) {
  const t = useT();
  const [checking, setChecking] = useState(false);
  const url = githubUrl(status.updates.enableUrl) ?? INSTALLATIONS_URL;
  // The Deploy button names the copy after the Worker, one-ai-memory unless the owner changed it.
  const name = status.updates.worker ?? "one-ai-memory";
  const check = async () => {
    setChecking(true);
    await linkCopy(installationIdOf(status.updates.enableUrl));
    setChecking(false);
  };
  return (
    <>
      <p>
        {appName
          ? withNodes(t("app.update.enable.text", { name }), { app: <strong>{appName}</strong> })
          : t("app.update.enable.textNoApp", { name })}
      </p>
      <ol className="steps">
        <li>{t("app.update.enable.step1")}</li>
        <li>{t("app.update.enable.step2")}</li>
        <li>{t("app.update.enable.step3")}</li>
      </ol>
      <div className="version-buttons">
        <NewTabLink href={url} className="btn btn-primary">
          {t("app.update.enable.open")} <ArrowUpRight size={16} aria-hidden />
        </NewTabLink>
        <Button kind="ghost" busy={checking} onClick={check}>
          {t("app.update.enable.recheck")}
        </Button>
      </div>
      <p className="muted small">{t("app.update.enable.note")}</p>
    </>
  );
}

/** Mode "terminal" (manual setup): the command to run in the project folder. */
function TerminalSteps() {
  const t = useT();
  return (
    <div className="version-action">
      <p>{t("app.update.terminal.text")}</p>
      <Snippet value="npm run update" />
      <p className="muted small">{t("app.update.terminal.note")}</p>
    </div>
  );
}

/** Releases with steps by hand, oldest first; `oneClick` explains why the button is missing. */
function ManualNotes({ releases, oneClick }: { releases: Release[]; oneClick: boolean }) {
  const t = useT();
  return (
    <div className="version-action">
      {releases.map((release) => {
        const url = githubUrl(release.url);
        return (
          <div key={release.version} className="warning-note version-note">
            <p className="version-note-title">{t("app.update.manual.title", { version: release.version })}</p>
            <p>{release.manual}</p>
            {url && (
              <NewTabLink href={url}>
                {t("app.update.manual.release")} <ArrowUpRight size={14} aria-hidden />
              </NewTabLink>
            )}
          </div>
        );
      })}
      {oneClick && <p className="muted small">{t("app.update.manual.note")}</p>}
    </div>
  );
}

// ---- linking the copy of the project ------------------------------------------------------------

/** What a recheck found wrong with the installation, said where updates are (the wizard says it in its own words). */
const LINK_ERRORS: Partial<Record<SetupError, MessageKey>> = {
  copy_check_failed: "app.update.link.checkFailed",
  too_many_repos: "app.update.link.tooMany",
  all_repos: "app.update.link.allRepos",
  memory_missing: "app.update.link.memoryMissing",
  no_repo: "app.update.link.memoryMissing",
  repo_public: "app.update.link.memoryMissing",
  wrong_install: "app.update.link.wrongInstall",
};

/**
 * Asks the server to look at the GitHub App's installation again (it finds the owner's copy
 * of the project among its repositories), then says whether one-click updates are on, or
 * what is wrong with the installation now.
 */
async function linkCopy(installationId: number | null): Promise<void> {
  try {
    const setup: SetupStatus = await recheckInstallation(installationId);
    invalidate("/api/settings", "/api/setup");
    const status = await refreshVersion();
    const problem = setup.mode === "wizard" && setup.error ? LINK_ERRORS[setup.error] : undefined;
    if (problem) toast(translate(problem, { repo: setup.mode === "wizard" ? (setup.repo ?? "") : "" }), "danger");
    else if (status.updates.mode === "app") toast(translate("app.update.linked"), "success");
    else toast(translate("app.update.notLinked"), "danger");
  } catch (error) {
    toast((error as Error).message, "danger");
  }
}

/** Set once the page has sent GitHub's installation_id: StrictMode runs effects twice. */
let installationHandled = false;

/**
 * After the setup, GitHub comes back to /?installation_id=<n>&setup_action=update when the
 * owner changes the app's repositories (adding their copy of the project, for updates):
 * the server checks that installation, and Settings shows the result.
 */
export function useInstallationReturn(): void {
  useEffect(() => {
    if (installationHandled) return;
    const id = new URLSearchParams(location.search).get("installation_id") ?? "";
    if (!/^[1-9]\d{0,14}$/.test(id)) return;
    installationHandled = true;
    dropParams(["installation_id", "setup_action"]);
    navigate(hrefOf({ page: "settings" }), { replace: true });
    void linkCopy(Number(id));
  }, []);
}

// ---- around every page ----------------------------------------------------------------------------

/** Once per page load: "Updated to <version>" when this browser last saw an older version. */
export function useUpdatedToast(status: VersionStatus | undefined): void {
  const current = status?.current;
  useEffect(() => {
    if (!current) return;
    const updated = newlyUpdated(current);
    if (updated) toast(translate("app.update.done", { version: updated }), "success");
  }, [current]);
}

/** A new version is out and not on its way yet: the dot on the Settings tab. */
export function updateAvailable(status: VersionStatus | undefined, progress: Progress | null): boolean {
  return !!status?.behind && !status.pending && !progress;
}

/** Only for security fixes, on every page but Settings (its Version card says it already). */
export function SecurityBanner({ status }: { status: VersionStatus | undefined }) {
  const t = useT();
  const route = useRoute();
  const dismissed = useDismissedSecurity();
  const progress = useProgress(status);
  const latest = status?.latest;
  if (!status || !latest || !status.security || !updateAvailable(status, progress)) return null;
  if (dismissed === latest || route.page === "settings") return null;
  return (
    <aside className="update-banner" aria-label={t("app.banner.security.label")}>
      <ShieldAlert size={19} className="update-banner-icon" aria-hidden />
      <p className="update-banner-text">
        <strong>{t("app.banner.security.title")}</strong> {t("app.banner.security.text", { version: latest })}
      </p>
      <a href={hrefOf({ page: "settings" })} onClick={onLinkClick} className="btn btn-secondary update-banner-action">
        {t("app.banner.security.action")}
      </a>
      <IconButton label={t("app.banner.security.dismiss")} onClick={() => dismissSecurityBanner(latest)}>
        <X size={16} />
      </IconButton>
    </aside>
  );
}
