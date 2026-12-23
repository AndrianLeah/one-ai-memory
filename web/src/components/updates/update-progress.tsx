/** An update on its way: GitHub has it, Cloudflare publishes it, and this page waits for the Worker to run it. */

import { ArrowUpRight, CircleCheck, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { compareVersions } from "../../../../src/release-format.ts";
import type { VersionStatus } from "../../api/index.ts";
import { useT } from "../../i18n/index.ts";
import { commitUrl, dashboardUrl, repoName } from "../../outside.ts";
import type { Progress } from "../../version.ts";
import { NewTabLink } from "../ui.tsx";

/** Asks every 10 s at first, every minute once it's slow, and stops after an hour (a forgotten tab costs little). */
const POLL_MS = 10_000;
const POLL_SLOW_MS = 60_000;
const SLOW_MS = 10 * 60_000;
const GIVE_UP_MS = 60 * 60_000;
const RELOAD_DELAY_MS = 2000;

/**
 * GitHub has the new version: asks until the Worker runs it, then reloads the page. Every
 * 10 s, every minute once it's slow, never while the tab is hidden (once when it shows
 * again), and not at all after an hour: "Check again" asks once more.
 */
export function UpdateProgress({ progress, status, reload }: { progress: Progress; status: VersionStatus; reload: () => void }) {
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
