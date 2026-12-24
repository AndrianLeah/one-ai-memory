/** Settings: the one thing to do, if there is one, then the look, privacy, the memory, the version and, folded, the technical details. */

import { useEffect, useState } from "react";
import { type Settings, useApi } from "../api/index.ts";
import { Credits } from "../components/credits.tsx";
import { ErrorNote, Loading } from "../components/ui.tsx";
import { tn, useT } from "../i18n/index.ts";
import { updateAvailable, useProgress, useVersion } from "../version.ts";
import { Appearance } from "./settings/appearance.tsx";
import { NoteSize } from "./settings/note-size.tsx";
import { ProtectedPaths } from "./settings/protected-paths.tsx";
import { SettingsSection } from "./settings/section.tsx";
import { Semantic } from "./settings/semantic.tsx";
import { Sensitive } from "./settings/sensitive.tsx";
import { Version, VersionFacts } from "./settings/version.tsx";
import { accessEnd, RenewAccess, Where, WhereFacts } from "./settings/where.tsx";

const VERSION_ID = "version";

export function SettingsPage() {
  const t = useT();
  const { data, error, reload } = useApi("GET /api/settings");
  const versionFirst = useVersionFirst();
  const end = data ? accessEnd(data) : null;
  const version = data && (
    <div id={VERSION_ID}>
      <Version appName={data.access.kind === "app" ? data.access.name : null} />
    </div>
  );

  return (
    <div className="page-wide">
      <header className="page-head">
        <div>
          <h1>{t("app.title.settings")}</h1>
          {/* The line keeps its height while the settings load. */}
          <p className="page-lede">{data ? <Summary end={end} /> : "\u00a0"}</p>
        </div>
      </header>
      {error && <ErrorNote error={error} onRetry={reload} />}
      {!data && !error && <Loading />}
      {data && (
        <>
          {end && <RenewAccess days={end.days} />}
          {versionFirst === true && version}
          <Appearance />
          <SettingsSection title={t("app.settings.privacy.title")} drawing="padlock">
            <Sensitive settings={data} />
            <ProtectedPaths settings={data} />
            <Where settings={data} />
          </SettingsSection>
          <SettingsSection title={t("app.title.memory")} drawing="jar">
            <Semantic settings={data} />
            <NoteSize settings={data} />
          </SettingsSection>
          {versionFirst === false && version}
          <Details settings={data} />
        </>
      )}
      <Credits />
    </div>
  );
}

/** Whether there is something to do, in a sentence; a new version is a link to its section. */
function Summary({ end }: { end: ReturnType<typeof accessEnd> }) {
  const t = useT();
  const { data: status } = useVersion();
  const ready = updateAvailable(status, useProgress(status)) ? status!.latest : null;
  return (
    <>
      {end ? (end.days > 0 ? tn("app.settings.summary.within", end.days) : t("app.settings.summary.now")) : t("app.settings.summary.ok")}{" "}
      {ready && <a href={`#${VERSION_ID}`}>{t("app.settings.summary.version", { version: ready })}</a>}
    </>
  );
}

/** What only a technical reader looks for: names, branches, counts. */
function Details({ settings }: { settings: Settings }) {
  const t = useT();
  const { data: index } = useApi("GET /api/semantic");
  const { data: status } = useVersion();
  return (
    <details className="settings-details">
      <summary>{t("app.settings.details")}</summary>
      <dl className="facts">
        <WhereFacts settings={settings} />
        {status && <VersionFacts status={status} />}
        {index?.state === "ready" && (
          <div>
            <dt>{t("app.settings.semantic.index")}</dt>
            <dd>{t("app.settings.semantic.passages", { total: index.indexed })}</dd>
          </div>
        )}
      </dl>
    </details>
  );
}

/**
 * Whether the version opens the page (a security fix, or an update on its way) or closes it; null until it is
 * known. The place is kept from then on, so "Check now" finding a version doesn't move the section away, and
 * the section waits for the answer (or an error) to appear in its place, not to jump there.
 */
function useVersionFirst(): boolean | null {
  const version = useVersion();
  const progress = useProgress(version.data);
  const urgent = (!!version.data?.behind && version.data.security) || !!version.data?.pending || !!progress;
  const [pinned, setPinned] = useState<boolean | null>(null);
  useEffect(() => {
    if (pinned === null && version.data) setPinned(urgent);
  }, [pinned, version.data, urgent]);
  return pinned ?? (version.data ? urgent : version.error ? false : null);
}
