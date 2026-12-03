import squirrel from "../assets/squirrel.svg";
import { Segmented } from "../components/ui.tsx";
import { LANGUAGES, type Lang, type MessageKey, setLang, useLang, useT } from "../i18n/index.ts";

/** Why the last sign-in failed: the server sends ?accesso=<reason> (src/web.ts). */
const REASONS: Record<string, MessageKey> = {
  negato: "app.login.reason.denied",
  scaduto: "app.login.reason.expired",
  annullato: "app.login.reason.canceled",
};

export function LoginPage() {
  const t = useT();
  const lang = useLang();
  const reason = REASONS[new URLSearchParams(location.search).get("accesso") ?? ""];
  const message = reason ? t(reason) : undefined;
  return (
    <div className="login">
      <div className="login-lang">
        <Segmented<Lang>
          small
          label={t("app.login.language")}
          value={lang}
          onChange={setLang}
          options={LANGUAGES.map((language) => ({ value: language.code, label: <span lang={language.code}>{language.name}</span> }))}
        />
      </div>
      <main className="login-card">
        <img className="login-logo" src={squirrel} alt="" width={128} height={128} />
        <h1>One AI Memory</h1>
        <p className="login-lede">{t("app.login.lede")}</p>
        {message && (
          <p className="login-error" role="alert">
            {message}
          </p>
        )}
        <a className="btn btn-ink btn-block" href="/login">
          {t("app.login.signIn")}
        </a>
        <p className="login-note">{t("app.login.note")}</p>
      </main>
      <p className="login-motto">{t("app.login.motto")}</p>
    </div>
  );
}
