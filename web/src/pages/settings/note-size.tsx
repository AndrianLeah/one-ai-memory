/** The size per note: past it a note shows up on Today, among the things to tidy up ("warn"), or assistants' writes are refused ("refuse"). */

import { useEffect, useState } from "react";
import type { Settings } from "../../api/index.ts";
import { Segmented } from "../../components/ui.tsx";
import { tn, useT } from "../../i18n/index.ts";
import { pressed } from "../../keys.ts";
import { Setting } from "./section.tsx";
import { useSave } from "./use-save.ts";

/** About how much text a printed page holds. */
const PAGE_KB = 2;

export function NoteSize({ settings }: { settings: Settings }) {
  const t = useT();
  // Two saves: leaving the field by choosing "Block it" changes both settings.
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
    <>
      <Setting
        title={<label htmlFor="setting-note-size">{t("app.settings.noteSize.limit")}</label>}
        text={<p>{tn("app.settings.noteSize.pages", Math.max(1, Math.round(kb / PAGE_KB)), { kb })}</p>}
      >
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
          <span>KB</span>
        </span>
      </Setting>
      <Setting title={t("app.settings.noteSize.past")} titleId="setting-note-mode" text={<p>{t("app.settings.noteSize.hint")}</p>} stack>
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
      </Setting>
    </>
  );
}
