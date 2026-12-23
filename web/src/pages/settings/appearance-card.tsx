/** The theme and the language, and how to add a language to the project. */

import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { Dialog } from "../../components/dialog.tsx";
import { LanguageSelect } from "../../components/language-select.tsx";
import { Button, Segmented, withNodes } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { changeTheme, type ThemeChoice, useTheme } from "../../theme.ts";

export function AppearanceCard() {
  const t = useT();
  const { choice } = useTheme();
  const [adding, setAdding] = useState(false);
  return (
    <section className="card settings-card">
      <h2 className="card-title">{t("app.settings.appearance.title")}</h2>
      <div className="setting-group">
        <p className="setting-label" id="setting-theme">
          {t("app.settings.appearance.theme")}
        </p>
        <Segmented<ThemeChoice>
          label={t("app.settings.appearance.theme")}
          labelledBy="setting-theme"
          value={choice}
          onChange={(value) => changeTheme(value, document.activeElement)}
          options={[
            { value: "light", label: t("app.settings.appearance.light") },
            { value: "dark", label: t("app.settings.appearance.dark") },
            { value: "system", label: t("app.settings.appearance.system") },
          ]}
        />
      </div>
      <div className="setting-group">
        <p className="setting-label" id="setting-language">
          {t("app.settings.appearance.language")}
        </p>
        <LanguageSelect className="setting-select" labelledBy="setting-language" />
      </div>
      <button type="button" className="link-button" onClick={() => setAdding(true)}>
        {t("app.settings.appearance.anotherLanguage")} <ArrowRight size={15} aria-hidden />
      </button>
      <AddLanguageDialog open={adding} onClose={() => setAdding(false)} />
    </section>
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
