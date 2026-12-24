/** The theme and the language, and how to add a language to the project. */

import { useState } from "react";
import { Dialog } from "../../components/dialog.tsx";
import { LanguageSelect } from "../../components/language-select.tsx";
import { Button, Segmented, withNodes } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { changeTheme, type ThemeChoice, useTheme } from "../../theme.ts";
import { Setting, SettingsSection } from "./section.tsx";

export function Appearance() {
  const t = useT();
  const { choice } = useTheme();
  const [adding, setAdding] = useState(false);
  const theme = (value: ThemeChoice, label: string) => ({
    value,
    label: (
      <>
        <Landscape of={value} />
        <span>{label}</span>
      </>
    ),
  });
  return (
    <SettingsSection title={t("app.settings.appearance.title")} drawing="sun-moon">
      <Setting title={t("app.settings.appearance.theme")} titleId="setting-theme" text={<p>{t("app.settings.appearance.themeText")}</p>} stack>
        <Segmented<ThemeChoice>
          kind="pictures"
          label={t("app.settings.appearance.theme")}
          labelledBy="setting-theme"
          value={choice}
          onChange={(value) => changeTheme(value, document.activeElement)}
          options={[
            theme("light", t("app.settings.appearance.light")),
            theme("dark", t("app.settings.appearance.dark")),
            theme("system", t("app.settings.appearance.system")),
          ]}
        />
      </Setting>
      <Setting
        title={t("app.settings.appearance.language")}
        titleId="setting-language"
        text={
          <button type="button" className="link-button" onClick={() => setAdding(true)}>
            {t("app.settings.appearance.anotherLanguage")}
          </button>
        }
      >
        <LanguageSelect className="setting-select" labelledBy="setting-language" />
      </Setting>
      <AddLanguageDialog open={adding} onClose={() => setAdding(false)} />
    </SettingsSection>
  );
}

/** The same hills by day, by night, and half and half for "as the device is". Its colors are the brand's, in every theme. */
function Landscape({ of: theme }: { of: ThemeChoice }) {
  const hills = "M0 44Q26 36 52 41T104 38V64H0Z";
  return (
    <svg className="landscape" viewBox="0 0 104 64" aria-hidden>
      <rect className={theme === "dark" ? "night" : "day"} width="104" height="64" />
      <path className={theme === "dark" ? "outline" : "land"} d={hills} />
      {theme === "light" && <circle className="land" cx="80" cy="20" r="8" />}
      {theme === "dark" && <path className="land" d="M80 12a9 9 0 1 0 6 15a11 11 0 0 1-6-15Z" />}
      {theme === "system" && (
        <>
          <path className="night" d="M60 0H104V64H40Z" />
          <path className="outline" d="M47 41Q74 44 104 38" />
          <path className="land" d="M84 12a9 9 0 1 0 6 15a11 11 0 0 1-6-15Z" />
          <circle className="land" cx="24" cy="20" r="8" />
        </>
      )}
    </svg>
  );
}

export function AddLanguageDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const code = (text: string) => <code>{text}</code>;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("app.settings.language.title")}
      footer={
        <Button kind="primary" onClick={onClose}>
          {t("app.common.done")}
        </Button>
      }
    >
      <p>{t("app.settings.language.intro")}</p>
      <ol className="steps">
        <li>
          {withNodes(t("app.settings.language.copy"), {
            files: code("*.en.ts"),
            folder: code("web/src/i18n/messages"),
            target: code("*.<code>.ts"),
            example: code("app.de.ts"),
          })}
        </li>
        <li>{t("app.settings.language.translate")}</li>
        <li>
          {withNodes(t("app.settings.language.register"), {
            file: code("web/src/i18n/translate.ts"),
            languages: code("LANGUAGES"),
          })}
        </li>
        <li>{withNodes(t("app.settings.language.pullRequest"), { guide: code("CONTRIBUTING.md") })}</li>
      </ol>
      <p className="muted small">{t("app.settings.language.fallback")}</p>
    </Dialog>
  );
}
