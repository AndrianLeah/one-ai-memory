import squirrel from "../assets/squirrel.webp";
import { LanguageSelect } from "../components/language-select.tsx";
import { type MessageKey, useT } from "../i18n/index.ts";

/** Why the last sign-in failed: the server sends ?signin=<reason> (src/session.ts). */
const REASONS: Record<string, MessageKey> = {
  denied: "app.login.reason.denied",
  expired: "app.login.reason.expired",
  cancelled: "app.login.reason.canceled",
};

export function LoginPage() {
  const t = useT();
  const reason = REASONS[new URLSearchParams(location.search).get("signin") ?? ""];
  const message = reason ? t(reason) : undefined;
  return (
    <div className="login">
      <div className="login-lang">
        <LanguageSelect fit label={t("app.login.language")} />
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
        <a className="btn btn-primary btn-block" href="/login">
          {t("app.login.signIn")}
        </a>
        <p className="login-note">{t("app.login.note")}</p>
      </main>
      <p className="login-motto">{t("app.login.motto")}</p>
    </div>
  );
}
