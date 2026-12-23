/** What changed in each release newer than the running one. */

import { ArrowUpRight, ShieldAlert } from "lucide-react";
import type { Release } from "../../api/index.ts";
import { useT } from "../../i18n/index.ts";
import { githubUrl } from "../../outside.ts";
import { longDate } from "../../time.ts";
import { Dialog } from "../dialog.tsx";
import { Button, NewTabLink, Tag } from "../ui.tsx";

/** A release day (YYYY-MM-DD) in the interface language, read as a local date. */
function releaseDay(date: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? longDate(`${date}T12:00:00`) : date;
}

export function WhatsNewDialog({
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
