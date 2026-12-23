/** The other ways to update: linking the copy of the project first, the terminal, and steps by hand. */

import { ArrowUpRight } from "lucide-react";
import type { Release, VersionStatus } from "../../api/index.ts";
import { useT } from "../../i18n/index.ts";
import { githubUrl, installationIdOf, INSTALLATIONS_URL } from "../../outside.ts";
import { Snippet } from "../snippet.tsx";
import { Button, NewTabLink, withNodes } from "../ui.tsx";
import { useLinkCopy } from "./link-copy.ts";

/** Mode "enable": add the copy of the project to the GitHub App, once. */
export function EnableSteps({ status, appName }: { status: VersionStatus; appName: string | null }) {
  const t = useT();
  const link = useLinkCopy();
  const url = githubUrl(status.updates.enableUrl) ?? INSTALLATIONS_URL;
  // The Deploy button names the copy after the Worker, one-ai-memory unless the owner changed it.
  const name = status.updates.worker ?? "one-ai-memory";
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
        <Button kind="ghost" busy={link.busy} onClick={() => void link.run(installationIdOf(status.updates.enableUrl))}>
          {t("app.update.enable.recheck")}
        </Button>
      </div>
      <p className="muted small">{t("app.update.enable.note")}</p>
    </>
  );
}

/** Mode "terminal" (manual setup): the command to run in the project folder. */
export function TerminalSteps() {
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
export function ManualNotes({ releases, oneClick }: { releases: Release[]; oneClick: boolean }) {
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
