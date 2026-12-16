/** Settings: what assistants may change, the sensitive-data check, the look and language, search by meaning, where the memory lives, the version. */

import { ArrowRight, ExternalLink, Lock, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { invalidate, request, type SemanticStatus, type Settings, useApi } from "../api.ts";
import { AssistantBadge } from "../assistants.tsx";
import { Button, Dialog, ErrorNote, Loading, Segmented, Tag, Toggle, toast, withNodes } from "../components/ui.tsx";
import { VersionCard } from "../components/updates.tsx";
import { LANGUAGES, type Lang, type MessageKey, setLang, tn, useLang, useT } from "../i18n/index.ts";
import { changeTheme, type ThemeChoice, useTheme } from "../theme.ts";
import { ago, daysUntil, dayAndTime, longDate } from "../time.ts";
import { useProgress, useVersion } from "../version.ts";

/** What the sensitive-data check looks for (src/guard.ts), grouped for people. */
const CATEGORIES: MessageKey[] = [
  "app.settings.category.passwords",
  "app.settings.category.tokens",
  "app.settings.category.cards",
  "app.settings.category.iban",
  "app.settings.category.taxCodes",
];

export function SettingsPage() {
  const t = useT();
  const settings = useApi<Settings>("/api/settings");
  const data = settings.data;
  const version = useVersion();
  const progress = useProgress(version.data);
  // A new version (or one on its way) comes first; otherwise the card closes the page. The
  // place is kept once known, so "Check now" finding a version doesn't move the card away,
  // and the card waits for the answer (or an error) to appear in its place, not to jump there.
  const urgent = !!version.data?.behind || !!version.data?.pending || !!progress;
  const [pinnedFirst, setPinnedFirst] = useState<boolean | null>(null);
  useEffect(() => {
    if (pinnedFirst === null && version.data) setPinnedFirst(urgent);
  }, [pinnedFirst, version.data, urgent]);
  const versionFirst = pinnedFirst ?? (version.data ? urgent : version.error ? false : null);

  const appName = data?.access.kind === "app" ? data.access.name : null;

  const save: Save = async (next, done) => {
    try {
      await request("PUT", "/api/settings", next);
      toast(done, "success");
      return true;
    } catch (e) {
      toast((e as Error).message, "danger");
      return false;
    } finally {
      invalidate("/api/settings", "/api/memory", "/api/file", "/api/semantic");
    }
  };

  return (
    <div className="page-wide">
      <header className="page-head">
        <div>
          <h1>{t("app.title.settings")}</h1>
          <p className="page-lede">{t("app.settings.lede")}</p>
        </div>
      </header>
      {settings.error && <ErrorNote error={settings.error} onRetry={settings.reload} />}
      {!data && !settings.error && <Loading />}
      {data && (
        <div className="settings-grid">
          <div className="stack">
            {versionFirst === true && <VersionCard appName={appName} />}
            <ProtectedPaths settings={data} save={save} />
            <SensitiveCard settings={data} save={save} />
            <NoteSizeCard settings={data} save={save} />
          </div>
          <div className="stack">
            <AppearanceCard />
            <SemanticCard settings={data} save={save} />
            <WhereCard settings={data} />
            {versionFirst === false && <VersionCard appName={appName} />}
          </div>
        </div>
      )}
    </div>
  );
}

type Save = (
  next: Pick<Settings, "protectedPaths" | "blockSensitive"> & Partial<Pick<Settings, "semanticSearch" | "noteSizeLimit" | "noteSizeMode">>,
  done: string,
) => Promise<boolean>;

function ProtectedPaths({ settings, save }: { settings: Settings; save: Save }) {
  const t = useT();
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState("");
  // Removing a protection asks in the app's own dialog, as Revoke and Delete do.
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    await save(
      { protectedPaths: settings.protectedPaths.filter((p) => p !== removing), blockSensitive: settings.blockSensitive },
      t("app.settings.protected.removed", { path: removing }),
    );
    setBusy(false);
    setRemoving(null);
  };

  const add = async () => {
    const path = value.trim();
    if (!path) return setAdding(false);
    await save({ protectedPaths: [...settings.protectedPaths, path], blockSensitive: settings.blockSensitive }, t("app.settings.protected.added", { path }));
    setValue("");
    setAdding(false);
  };

  return (
    <section className="card settings-card">
      <h2 className="card-title">{t("app.settings.protected.title")}</h2>
      <p className="muted">{t("app.settings.protected.text")}</p>
      <div className="chips">
        {settings.protectedPaths.map((path) => (
          <span key={path} className="chip mono">
            <Lock size={14} aria-hidden />
            {path}
            <button
              type="button"
              className="chip-remove"
              aria-label={t("app.settings.protected.remove", { path })}
              onClick={() => setRemoving(path)}
            >
              <X size={13} />
            </button>
          </span>
        ))}
        {adding ? (
          <form
            className="chip-form"
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
          >
            <input
              className="input mono"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={t("app.settings.protected.placeholder")}
              aria-label={t("app.settings.protected.pathLabel")}
              autoFocus
              onKeyDown={(e) => e.key === "Escape" && setAdding(false)}
            />
            <Button kind="primary" type="submit">
              {t("app.settings.protected.add")}
            </Button>
          </form>
        ) : (
          <button type="button" className="chip chip-add" onClick={() => setAdding(true)}>
            <Plus size={14} aria-hidden /> {t("app.settings.protected.addPath")}
          </button>
        )}
      </div>
      <p className="muted small">{t("app.settings.protected.folderHint")}</p>
      <Dialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title={t("app.settings.protected.removeTitle", { path: removing ?? "" })}
        footer={
          <>
            <Button kind="ghost" onClick={() => setRemoving(null)}>
              {t("app.common.cancel")}
            </Button>
            <Button kind="danger" busy={busy} onClick={() => void remove()}>
              {t("app.settings.protected.removeConfirm")}
            </Button>
          </>
        }
      >
        <p>{removing === "context.md" ? t("app.settings.protected.removeContext") : t("app.settings.protected.removeOther")}</p>
      </Dialog>
    </section>
  );
}

function SensitiveCard({ settings, save }: { settings: Settings; save: Save }) {
  const t = useT();
  const [showExceptions, setShowExceptions] = useState(false);
  const count = settings.sensitiveExceptions.length;
  return (
    <section className="card settings-card">
      <div className="card-title-row">
        <h2 className="card-title">{t("app.settings.sensitive.title")}</h2>
        <Toggle
          label={t("app.settings.sensitive.title")}
          checked={settings.blockSensitive}
          onChange={(blockSensitive) =>
            save(
              { protectedPaths: settings.protectedPaths, blockSensitive },
              blockSensitive ? t("app.settings.sensitive.on") : t("app.settings.sensitive.off"),
            )
          }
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
              <AssistantBadge name={c.client === "web" ? t("app.you") : c.label} client={c.client} size={30} />
              <span>
                <span className="writer-subject">{c.subject}</span>
                <span className="writer-meta">
                  {c.client === "web" ? t("app.youFromApp") : c.label} · {dayAndTime(c.date)} ·{" "}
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

/** The size per note: past it a note shows up under Memory health ("warn"), or assistants' writes are refused ("refuse"). */
function NoteSizeCard({ settings, save }: { settings: Settings; save: Save }) {
  const t = useT();
  const kb = Math.round(settings.noteSizeLimit / 1024);
  const [value, setValue] = useState(String(kb));
  useEffect(() => setValue(String(kb)), [kb]);
  const keep = { protectedPaths: settings.protectedPaths, blockSensitive: settings.blockSensitive };

  // Saved when the field is left or Enter is pressed; the server says the range when the number is out of it.
  const commit = async () => {
    const next = Number(value.trim());
    if (!value.trim() || next === kb) return setValue(String(kb));
    // A refused number goes back; a saved one comes back with the settings.
    if (!(await save({ ...keep, noteSizeLimit: Math.round(next * 1024) }, t("app.settings.noteSize.saved", { kb: next })))) setValue(String(kb));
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
            onChange={(e) => setValue(e.target.value.replace(/[^\d]/g, ""))}
            onBlur={() => void commit()}
            onKeyDown={(e) => {
              if (e.key === "Escape") setValue(String(kb));
              if (e.key === "Enter") e.currentTarget.blur(); // leaving the field saves it, once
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
          onChange={(noteSizeMode) =>
            save({ ...keep, noteSizeMode }, noteSizeMode === "refuse" ? t("app.settings.noteSize.refuseOn") : t("app.settings.noteSize.warnOn"))
          }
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

/** Search by meaning: the switch, and how far the index is. While it fills, this page fills it a step at a time. */
function SemanticCard({ settings, save }: { settings: Settings; save: Save }) {
  const t = useT();
  const loaded = useApi<SemanticStatus>("/api/semantic");
  const [live, setLive] = useState<SemanticStatus | null>(null);
  const status = live ?? loaded.data;

  useEffect(() => {
    if (status?.state !== "filling") return;
    let stopped = false;
    const timer = setTimeout(() => {
      request<SemanticStatus>("POST", "/api/semantic/fill")
        .then((next) => !stopped && setLive(next))
        .catch(() => undefined); // the next visit goes on from here
    }, 300);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [status]);

  const percent = status && status.total ? Math.round((Math.min(status.indexed, status.total) / status.total) * 100) : 0;
  return (
    <section className="card settings-card">
      <div className="card-title-row">
        <h2 className="card-title">{t("app.settings.semantic.title")}</h2>
        <Toggle
          label={t("app.settings.semantic.title")}
          checked={settings.semanticSearch}
          onChange={async (semanticSearch) => {
            await save(
              { protectedPaths: settings.protectedPaths, blockSensitive: settings.blockSensitive, semanticSearch },
              semanticSearch ? t("app.settings.semantic.on") : t("app.settings.semantic.off"),
            );
            setLive(null);
          }}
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

function AppearanceCard() {
  const t = useT();
  const lang = useLang();
  const { choice } = useTheme();
  const [adding, setAdding] = useState(false);
  const code = (text: string) => <code>{text}</code>;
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
        <Segmented<Lang>
          label={t("app.settings.appearance.language")}
          labelledBy="setting-language"
          value={lang}
          onChange={setLang}
          options={LANGUAGES.map((language) => ({ value: language.code, label: <span lang={language.code}>{language.name}</span> }))}
        />
      </div>
      <button type="button" className="link-button" onClick={() => setAdding(true)}>
        {t("app.settings.appearance.anotherLanguage")} <ArrowRight size={15} aria-hidden />
      </button>
      <Dialog
        open={adding}
        onClose={() => setAdding(false)}
        title={t("app.settings.language.title")}
        footer={
          <Button kind="primary" onClick={() => setAdding(false)}>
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
              file: code("web/src/i18n/index.ts"),
              languages: code("LANGUAGES"),
              type: code("Lang"),
              dictionaries: code("DICTIONARIES"),
            })}
          </li>
          <li>{withNodes(t("app.settings.language.pullRequest"), { guide: code("CONTRIBUTING.md") })}</li>
        </ol>
        <p className="muted small">{t("app.settings.language.fallback")}</p>
      </Dialog>
    </section>
  );
}

function WhereCard({ settings }: { settings: Settings }) {
  const t = useT();
  const [renewing, setRenewing] = useState(false);
  const days = settings.tokenExpiresAt ? daysUntil(settings.tokenExpiresAt) : null;
  const tone = days === null ? "neutral" : days <= 0 ? "danger" : days <= 14 ? "warning" : "success";
  const access = settings.access;
  const last = settings.lastChange;
  return (
    <section className="card settings-card">
      <h2 className="card-title">{t("app.settings.where.title")}</h2>
      <dl className="facts">
        <div>
          <dt>{t("app.settings.where.repository")}</dt>
          <dd>
            <a className="mono" href={`https://github.com/${settings.repo}`} target="_blank" rel="noopener noreferrer">
              {settings.repo} · {settings.branch} <ExternalLink size={13} aria-hidden />
            </a>
          </dd>
        </div>
        <div>
          <dt>{t("app.settings.where.lastChange")}</dt>
          <dd>{last ? `${ago(last.date)} · ${last.client === "web" ? t("app.settings.where.byYou") : last.label}` : t("app.settings.where.none")}</dd>
        </div>
        {access.kind === "app" ? (
          <div>
            <dt>{t("app.settings.where.githubAccess")}</dt>
            <dd>
              <a href={access.htmlUrl} target="_blank" rel="noopener noreferrer">
                {t("app.settings.where.app", { name: access.name })} <ExternalLink size={13} aria-hidden />
              </a>
              <Tag tone="success">{t("app.settings.where.renewsItself")}</Tag>
            </dd>
          </div>
        ) : (
          <div>
            <dt>{t("app.settings.where.token")}</dt>
            <dd>
              {settings.tokenExpiresAt ? (
                <>
                  {days !== null && days <= 0
                    ? t("app.settings.where.expired", { date: longDate(settings.tokenExpiresAt) })
                    : t("app.settings.where.expires", { date: longDate(settings.tokenExpiresAt) })}{" "}
                  <Tag tone={tone}>{days !== null && days > 0 ? tn("app.settings.where.inDays", days) : t("app.settings.where.renew")}</Tag>
                </>
              ) : (
                <span className="muted">{t("app.settings.where.noExpiry")}</span>
              )}
            </dd>
          </div>
        )}
      </dl>
      {access.kind === "token" && (
        <>
          <Button kind="secondary" onClick={() => setRenewing(true)}>
            {t("app.settings.where.howToRenew")}
          </Button>
          <Dialog
            open={renewing}
            onClose={() => setRenewing(false)}
            title={t("app.settings.renew.title")}
            footer={
              <Button kind="primary" onClick={() => setRenewing(false)}>
                {t("app.common.done")}
              </Button>
            }
          >
            <ol className="steps">
              <li>{t("app.settings.renew.step1")}</li>
              <li>{withNodes(t("app.settings.renew.step2"), { command: <code>npx wrangler secret put GITHUB_TOKEN</code> })}</li>
              <li>{t("app.settings.renew.step3")}</li>
            </ol>
            <p className="muted small">{t("app.settings.renew.note")}</p>
          </Dialog>
        </>
      )}
    </section>
  );
}
