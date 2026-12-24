/** The sensitive-data check, and what was saved despite it. */

import { useState } from "react";
import type { Settings } from "../../api/index.ts";
import { AssistantBadge } from "../../assistants.tsx";
import { Dialog } from "../../components/dialog.tsx";
import { Toggle, withNodes } from "../../components/ui.tsx";
import { tn, useT } from "../../i18n/index.ts";
import { dayAndTime } from "../../time.ts";
import { whoOf } from "../../who.ts";
import { Setting } from "./section.tsx";
import { useSave } from "./use-save.ts";

/** What the check looks for is in its title and text: keep them as src/guard.ts. */
export function Sensitive({ settings }: { settings: Settings }) {
  const t = useT();
  const { run } = useSave(settings);
  const [showExceptions, setShowExceptions] = useState(false);
  const count = settings.sensitiveExceptions.length;
  return (
    <>
      <Setting
        title={t("app.settings.sensitive.title")}
        text={
          <>
            <p>
              {t("app.settings.sensitive.text")} {count === 0 && t("app.settings.sensitive.noExceptions")}
            </p>
            {count > 0 && (
              <button type="button" className="link-button" onClick={() => setShowExceptions(true)}>
                {tn("app.settings.sensitive.exceptions", count)}
              </button>
            )}
            {!settings.blockSensitive && <p className="warning-note">{t("app.settings.sensitive.offWarning")}</p>}
          </>
        }
      >
        <Toggle
          label={t("app.settings.sensitive.title")}
          checked={settings.blockSensitive}
          onChange={(blockSensitive) => void run({ blockSensitive }, blockSensitive ? t("app.settings.sensitive.on") : t("app.settings.sensitive.off"))}
        />
      </Setting>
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
    </>
  );
}
