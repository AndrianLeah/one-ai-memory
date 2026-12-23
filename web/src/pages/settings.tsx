/** Settings: what assistants may change, the sensitive-data check, the look and language, search by meaning, where the memory lives, the version. */

import { useEffect, useState } from "react";
import { useApi } from "../api/index.ts";
import { ErrorNote, Loading } from "../components/ui.tsx";
import { VersionCard } from "../components/updates/version-card.tsx";
import { useT } from "../i18n/index.ts";
import { useProgress, useVersion } from "../version.ts";
import { AppearanceCard } from "./settings/appearance-card.tsx";
import { NoteSizeCard } from "./settings/note-size-card.tsx";
import { ProtectedPaths } from "./settings/protected-paths.tsx";
import { SemanticCard } from "./settings/semantic-card.tsx";
import { SensitiveCard } from "./settings/sensitive-card.tsx";
import { WhereCard } from "./settings/where-card.tsx";

export function SettingsPage() {
  const t = useT();
  const settings = useApi("GET /api/settings");
  const data = settings.data;
  const versionFirst = useVersionFirst();
  const appName = data?.access.kind === "app" ? data.access.name : null;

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
            <ProtectedPaths settings={data} />
            <SensitiveCard settings={data} />
            <NoteSizeCard settings={data} />
          </div>
          <div className="stack">
            <AppearanceCard />
            <SemanticCard settings={data} />
            <WhereCard settings={data} />
            {versionFirst === false && <VersionCard appName={appName} />}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Whether the version card opens the page (a new version, or one on its way) or closes it; null until it is
 * known. The place is kept from then on, so "Check now" finding a version doesn't move the card away, and the
 * card waits for the answer (or an error) to appear in its place, not to jump there.
 */
function useVersionFirst(): boolean | null {
  const version = useVersion();
  const progress = useProgress(version.data);
  const urgent = !!version.data?.behind || !!version.data?.pending || !!progress;
  const [pinned, setPinned] = useState<boolean | null>(null);
  useEffect(() => {
    if (pinned === null && version.data) setPinned(urgent);
  }, [pinned, version.data, urgent]);
  return pinned ?? (version.data ? urgent : version.error ? false : null);
}
