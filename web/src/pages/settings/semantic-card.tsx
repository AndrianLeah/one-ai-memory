/** Search by meaning: the switch, and how far the index is. While it fills, this page fills it a step at a time. */

import { useEffect } from "react";
import { request, type Settings, setCached, useApi } from "../../api/index.ts";
import { Toggle } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { createFiller } from "./change.ts";
import { useSave } from "./use-save.ts";

const fillOn = createFiller(() => request("POST /api/semantic/fill"));

export function SemanticCard({ settings }: { settings: Settings }) {
  const t = useT();
  const { run } = useSave(settings);
  const { data: status } = useApi("GET /api/semantic");

  useEffect(() => fillOn(status, (next) => setCached("GET /api/semantic", next)), [status]);

  const percent = status && status.total ? Math.round((Math.min(status.indexed, status.total) / status.total) * 100) : 0;
  return (
    <section className="card settings-card">
      <div className="card-title-row">
        <h2 className="card-title">{t("app.settings.semantic.title")}</h2>
        <Toggle
          label={t("app.settings.semantic.title")}
          checked={settings.semanticSearch}
          onChange={(semanticSearch) => void run({ semanticSearch }, semanticSearch ? t("app.settings.semantic.on") : t("app.settings.semantic.off"))}
        />
      </div>
      <p className="muted">{t("app.settings.semantic.text")}</p>
      {status?.state === "ready" && <p className="muted small">{t("app.settings.semantic.ready", { n: status.indexed })}</p>}
      {status?.state === "filling" && (
        <>
          <span className="meter" role="meter" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={t("app.settings.semantic.title")}>
            <span style={{ width: `${percent}%` }} />
          </span>
          <p className="muted small">{t("app.settings.semantic.filling", { indexed: Math.min(status.indexed, status.total), total: status.total })}</p>
        </>
      )}
      {status?.state === "paused" && <p className="warning-note">{t("app.settings.semantic.paused")}</p>}
      {status?.state === "unavailable" && <p className="warning-note">{t("app.settings.semantic.unavailable")}</p>}
      {status?.state === "off" && <p className="muted small">{t("app.settings.semantic.offNote")}</p>}
    </section>
  );
}
