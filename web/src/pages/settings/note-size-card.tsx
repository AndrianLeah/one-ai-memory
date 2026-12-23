/** The size per note: past it a note shows up under Memory health ("warn"), or assistants' writes are refused ("refuse"). */

import { useEffect, useState } from "react";
import type { Settings } from "../../api/index.ts";
import { Segmented } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { pressed } from "../../keys.ts";
import { useSave } from "./use-save.ts";

export function NoteSizeCard({ settings }: { settings: Settings }) {
  const t = useT();
  // Two saves: leaving the field by choosing "Refuse" changes both settings.
  const limit = useSave(settings);
  const mode = useSave(settings);
  const kb = Math.round(settings.noteSizeLimit / 1024);
  const [value, setValue] = useState(String(kb));
  useEffect(() => setValue(String(kb)), [kb]);

  // Saved when the field is left or Enter is pressed; the server says the range when the number is out of it.
  const commit = async () => {
    const next = Number(value.trim());
    if (!value.trim() || next === kb) return setValue(String(kb));
    // A refused number goes back; a saved one comes back with the settings.
    if (!(await limit.run({ noteSizeLimit: Math.round(next * 1024) }, t("app.settings.noteSize.saved", { kb: next })))) setValue(String(kb));
  };

  return (
    <section className="card settings-card">
      <h2 className="card-title">{t("app.settings.noteSize.title")}</h2>
      <p className="muted">{t("app.settings.noteSize.text")}</p>
      <div className="setting-group">
        <label className="setting-label" htmlFor="setting-note-size">
          {t("app.settings.noteSize.limit")}
        </label>
        <span className="size-field">
          <input
            id="setting-note-size"
            className="input"
            inputMode="numeric"
            value={value}
            readOnly={limit.busy}
            onChange={(e) => setValue(e.target.value.replace(/[^\d]/g, ""))}
            onBlur={() => void commit()}
            onKeyDown={(e) => {
              if (pressed(e, "Escape")) setValue(String(kb));
              if (pressed(e, "Enter")) e.currentTarget.blur(); // leaving the field saves it, once
            }}
          />
          <span className="muted">KB</span>
        </span>
      </div>
      <div className="setting-group">
        <p className="setting-label" id="setting-note-mode">
          {t("app.settings.noteSize.past")}
        </p>
        <Segmented<Settings["noteSizeMode"]>
          label={t("app.settings.noteSize.past")}
          labelledBy="setting-note-mode"
          value={settings.noteSizeMode}
          onChange={(noteSizeMode) => void mode.run({ noteSizeMode }, noteSizeMode === "refuse" ? t("app.settings.noteSize.refuseOn") : t("app.settings.noteSize.warnOn"))}
          options={[
            { value: "warn", label: t("app.settings.noteSize.warn") },
            { value: "refuse", label: t("app.settings.noteSize.refuse") },
          ]}
        />
      </div>
      <p className="muted small">{t("app.settings.noteSize.hint")}</p>
    </section>
  );
}
