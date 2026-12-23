/** Where the memory lives: its repository, its last change, and how the server reaches GitHub. */

import { ExternalLink } from "lucide-react";
import { useState } from "react";
import type { Settings } from "../../api/index.ts";
import { Dialog } from "../../components/dialog.tsx";
import { Button, NewTabLink, Tag, withNodes } from "../../components/ui.tsx";
import { tn, useT } from "../../i18n/index.ts";
import { repoUrl } from "../../outside.ts";
import { ago, daysUntil, longDate } from "../../time.ts";
import { whoOf } from "../../who.ts";

export function WhereCard({ settings }: { settings: Settings }) {
  const t = useT();
  const [renewing, setRenewing] = useState(false);
  const access = settings.access;
  const last = settings.lastChange;
  return (
    <section className="card settings-card">
      <h2 className="card-title">{t("app.settings.where.title")}</h2>
      <dl className="facts">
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
            <dd>{settings.tokenExpiresAt ? <Expiry date={settings.tokenExpiresAt} /> : <span className="muted">{t("app.settings.where.noExpiry")}</span>}</dd>
          </div>
        )}
      </dl>
      {access.kind === "token" && (
        <>
          <Button kind="secondary" onClick={() => setRenewing(true)}>
            {t("app.settings.where.howToRenew")}
          </Button>
          <RenewDialog open={renewing} onClose={() => setRenewing(false)} />
        </>
      )}
    </section>
  );
}

/** When the personal token stops working, and how near that is. */
function Expiry({ date }: { date: string }) {
  const t = useT();
  const days = daysUntil(date);
  return (
    <>
      {t(days <= 0 ? "app.settings.where.expired" : "app.settings.where.expires", { date: longDate(date) })}{" "}
      <Tag tone={days <= 0 ? "danger" : days <= 14 ? "warning" : "success"}>{days > 0 ? tn("app.settings.where.inDays", days) : t("app.settings.where.renew")}</Tag>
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
