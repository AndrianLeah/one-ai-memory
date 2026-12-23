/** The choice of the interface's language: in Settings, on the sign-in page and in the setup wizard. */

import { LANGUAGE_OPTIONS, type Lang, setLang, t, useLang } from "../i18n/index.ts";
import { toast } from "../toast.ts";
import { Select } from "./ui.tsx";

/** The props of Select that say how it looks and what names it. */
export function LanguageSelect(props: { label?: string; labelledBy?: string; fit?: boolean; className?: string }) {
  const lang = useLang();
  const choose = async (next: Lang) => {
    if (!(await setLang(next))) toast(t("app.ui.languageFailed"), "danger");
  };
  return <Select<Lang> {...props} value={lang} onChange={(next) => void choose(next)} options={LANGUAGE_OPTIONS} />;
}
