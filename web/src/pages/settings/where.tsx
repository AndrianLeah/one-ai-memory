/** Where the memory lives and how the server reaches it on GitHub: the row, the access that runs out, the details. */

import { ExternalLink } from "lucide-react";
import { useId, useState } from "react";
import type { Settings } from "../../api/index.ts";
import { Dialog } from "../../components/dialog.tsx";
import { Button, Engraving, NewTabLink, Tag, withNodes } from "../../components/ui.tsx";
import { tn, useT } from "../../i18n/index.ts";
import { repoUrl } from "../../outside.ts";
import { ago, daysUntil, longDate } from "../../time.ts";
import { whoOf } from "../../who.ts";
import { Setting } from "./section.tsx";

/** How many days before the end of the access Settings opens with it. */
const SOON_DAYS = 14;

/** The day the personal token stops working, when it is near or past; null when there is nothing to do. */
export function accessEnd(settings: Settings): { date: string; days: number } | null {
  if (settings.access.kind !== "token" || !settings.tokenExpiresAt) return null;
  const days = daysUntil(settings.tokenExpiresAt);
  return days <= SOON_DAYS ? { date: settings.tokenExpiresAt, days } : null;
}

/** The one thing to do: renew the access before the assistants stop reading. */
export function RenewAccess({ days }: { days: number }) {
  const t = useT();
  const titleId = useId();
  return (
    <section className="task" aria-labelledby={titleId}>
      <Engraving of="key" />
      <div className="task-text">
        <h2 id={titleId}>{days > 0 ? tn("app.settings.expiry.title", days) : t("app.settings.expiry.expired")}</h2>
        <p>{days > 0 ? t("app.settings.expiry.text") : t("app.settings.expiry.expiredText")}</p>
      </div>
      <HowToRenew main />
    </section>
  );
}

function HowToRenew({ main = false }: { main?: boolean }) {
  const t = useT();
  const [renewing, setRenewing] = useState(false);
  return (
    <>
      {main ? (
        <Button kind="primary" onClick={() => setRenewing(true)}>
          {t("app.settings.where.howToRenew")}
        </Button>
      ) : (
        <button type="button" className="link-button" onClick={() => setRenewing(true)}>
          {t("app.settings.where.howToRenew")}
        </button>
      )}
      <RenewDialog open={renewing} onClose={() => setRenewing(false)} />
    </>
  );
}

export function Where({ settings }: { settings: Settings }) {
  const t = useT();
  return (
    <Setting
      title={t("app.settings.where.title")}
      text={<p>{withNodes(t("app.settings.where.text"), { repo: <span className="mono">{settings.repo}</span> })}</p>}
    >
      <NewTabLink className="link-button" href={repoUrl(settings.repo)}>
        {t("app.note.openOnGitHub")} <ExternalLink size={15} aria-hidden />
      </NewTabLink>
    </Setting>
  );
}

/** Its rows among the technical details. */
export function WhereFacts({ settings }: { settings: Settings }) {
  const t = useT();
  const access = settings.access;
  const last = settings.lastChange;
  return (
    <>
      <div>
        <dt>{t("app.settings.where.repository")}</dt>
        <dd>
          <NewTabLink className="mono" href={repoUrl(settings.repo)}>
            {settings.repo} · {settings.branch} <ExternalLink size={13} aria-hidden />
          </NewTabLink>
        </dd>
      </div>
      <div>
        <dt>{t("app.settings.where.lastChange")}</dt>
        <dd>{last ? `${ago(last.date)} · ${whoOf(last, t("app.settings.where.byYou"))}` : t("app.settings.where.none")}</dd>
      </div>
      {access.kind === "app" ? (
        <div>
          <dt>{t("app.settings.where.githubAccess")}</dt>
          <dd>
            <NewTabLink href={access.htmlUrl}>
              {t("app.settings.where.app", { name: access.name })} <ExternalLink size={13} aria-hidden />
            </NewTabLink>
            <Tag tone="success">{t("app.settings.where.renewsItself")}</Tag>
          </dd>
        </div>
      ) : (
        <div>
          <dt>{t("app.settings.where.token")}</dt>
          <dd>
            {settings.tokenExpiresAt ? <Expiry date={settings.tokenExpiresAt} /> : <span className="muted">{t("app.settings.where.noExpiry")}</span>}
            {!accessEnd(settings) && <HowToRenew />}
          </dd>
        </div>
      )}
    </>
  );
}

/** When the personal token stops working, and how near that is. */
function Expiry({ date }: { date: string }) {
  const t = useT();
  const days = daysUntil(date);
  return (
    <>
      {t(days <= 0 ? "app.settings.where.expired" : "app.settings.where.expires", { date: longDate(date) })}{" "}
      <Tag tone={days <= 0 ? "danger" : days <= SOON_DAYS ? "warning" : "success"}>{days > 0 ? tn("app.settings.where.inDays", days) : t("app.settings.where.renew")}</Tag>
    </>
  );
}

function RenewDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("app.settings.renew.title")}
      footer={
        <Button kind="primary" onClick={onClose}>
          {t("app.common.done")}
        </Button>
      }
    >
      <ol className="steps">
        <li>{t("app.settings.renew.step1")}</li>
        <li>{withNodes(t("app.settings.renew.step2"), { command: <code>npx wrangler secret put GITHUB_TOKEN</code> })}</li>
        <li>{t("app.settings.renew.step3")}</li>
      </ol>
      <p className="muted small">{t("app.settings.renew.note")}</p>
    </Dialog>
  );
}
