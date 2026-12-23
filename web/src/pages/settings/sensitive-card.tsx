/** The sensitive-data check, and what was saved despite it. */

import { ArrowRight } from "lucide-react";
import { useState } from "react";
import type { Settings } from "../../api/index.ts";
import { AssistantBadge } from "../../assistants.tsx";
import { Dialog } from "../../components/dialog.tsx";
import { Tag, Toggle, withNodes } from "../../components/ui.tsx";
import { type MessageKey, tn, useT } from "../../i18n/index.ts";
import { dayAndTime } from "../../time.ts";
import { whoOf } from "../../who.ts";
import { useSave } from "./use-save.ts";

/** What the check looks for (src/guard.ts), grouped for people. */
const CATEGORIES: MessageKey[] = [
  "app.settings.category.passwords",
  "app.settings.category.tokens",
  "app.settings.category.cards",
  "app.settings.category.iban",
  "app.settings.category.taxCodes",
];

export function SensitiveCard({ settings }: { settings: Settings }) {
  const t = useT();
  const { run } = useSave(settings);
  const [showExceptions, setShowExceptions] = useState(false);
  const count = settings.sensitiveExceptions.length;
  return (
    <section className="card settings-card">
      <div className="card-title-row">
        <h2 className="card-title">{t("app.settings.sensitive.title")}</h2>
        <Toggle
          label={t("app.settings.sensitive.title")}
          checked={settings.blockSensitive}
          onChange={(blockSensitive) => void run({ blockSensitive }, blockSensitive ? t("app.settings.sensitive.on") : t("app.settings.sensitive.off"))}
        />
      </div>
      <p className="muted">{t("app.settings.sensitive.text")}</p>
      {!settings.blockSensitive && <p className="warning-note">{t("app.settings.sensitive.offWarning")}</p>}
      <p className="tags">
        {CATEGORIES.map((key) => (
          <Tag key={key}>{t(key)}</Tag>
        ))}
      </p>
      {count > 0 ? (
        <button type="button" className="link-button" onClick={() => setShowExceptions(true)}>
          {tn("app.settings.sensitive.exceptions", count)} · {t("app.settings.sensitive.seeHistory")} <ArrowRight size={15} aria-hidden />
        </button>
      ) : (
        <p className="muted small">{t("app.settings.sensitive.noExceptions")}</p>
      )}
      <Dialog open={showExceptions} onClose={() => setShowExceptions(false)} title={t("app.settings.sensitive.exceptionsTitle")} wide>
        <ul className="timeline">
          {settings.sensitiveExceptions.map((c) => (
            <li key={c.sha}>
              <AssistantBadge name={whoOf(c, t("app.you"))} client={c.client} size={30} />
              <span>
                <span className="writer-subject">{c.subject}</span>
                <span className="writer-meta">
                  {whoOf(c, t("app.youFromApp"))} · {dayAndTime(c.date)} ·{" "}
                  {withNodes(t("app.settings.sensitive.commit"), { sha: <span className="mono">{c.sha.slice(0, 7)}</span> })}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <p className="muted small">{t("app.settings.sensitive.historyNote")}</p>
      </Dialog>
    </section>
  );
}
