/**
 * The installation wizard (design/mockup/*-06-installazione-*.png). app.tsx shows it
 * while GET /api/setup says mode "wizard" and a step other than "done"; each step, in
 * setup/, talks to src/setup/ and then calls reload(), so the server says where we are.
 */

import { useEffect, useState } from "react";
import type { Resource, SetupStatus } from "../api/index.ts";
import squirrelSmall from "../assets/squirrel-small.webp";
import { StarInvite } from "../components/credits.tsx";
import { LanguageSelect } from "../components/language-select.tsx";
import { useLang, useT } from "../i18n/index.ts";
import { dropParams } from "../router.ts";
import { ConnectStep } from "./setup/connect-step.tsx";
import { GithubStep, SigninStep } from "./setup/github-step.tsx";
import { type Notice, NOTICE_PARAMS, noticeIn, type WrongAccount } from "./setup/notice.ts";
import { NoticeBar } from "./setup/notice-bar.tsx";
import { ProfileStep } from "./setup/profile-step.tsx";
import { Rail } from "./setup/rail.tsx";
import { RepoStep } from "./setup/repo-step.tsx";
import type { Wizard } from "./setup/steps.ts";
import { type InstallationReturn, useInstallationReturn } from "./setup/use-installation-return.ts";
import "../styles/setup.css";

type Reload = Resource<SetupStatus>["reload"];

export function SetupPage({ status, reload }: { status: SetupStatus; reload: Reload }) {
  const t = useT();
  const lang = useLang();
  // Read once, then kept here: the address loses its ?setup=… / ?signin=… right away.
  const [notice, setNotice] = useState<Notice | null>(() => noticeIn(location.search));
  const installation = useInstallationReturn(status, reload);

  useEffect(() => {
    document.title = t("setup.documentTitle");
  }, [t, lang]);

  useEffect(() => dropParams(NOTICE_PARAMS), []);

  if (status.mode !== "wizard") return null;

  const wrongAccount = notice?.kind === "wrongAccount" ? notice : null;

  return (
    <div className="setup">
      <header className="setup-top">
        <span className="brand setup-brand">
          <img src={squirrelSmall} alt="" width={32} height={32} />
          <span>One AI Memory</span>
        </span>
        <div className="setup-top-end">
          <span className="setup-duration">{t("setup.top.duration")}</span>
          <div className="setup-lang">
            <LanguageSelect fit label={t("setup.top.language")} />
          </div>
        </div>
      </header>

      <div className="setup-main">
        <Rail status={status} />
        <div className="setup-column">
          <main id="main" className="card setup-card">
            {notice && notice.kind !== "wrongAccount" && <NoticeBar notice={notice.kind} login={status.ownerLogin} onDismiss={() => setNotice(null)} />}
            <StepBody status={status} reload={reload} wrongAccount={wrongAccount} installation={installation} />
          </main>
          {(status.step === "connect" || status.step === "done") && <StarInvite />}
        </div>
      </div>
    </div>
  );
}

function StepBody({
  status,
  reload,
  wrongAccount,
  installation,
}: {
  status: Wizard;
  reload: Reload;
  wrongAccount: WrongAccount | null;
  installation: InstallationReturn;
}) {
  switch (status.step) {
    case "github":
      return <GithubStep status={status} reload={reload} wrongAccount={wrongAccount} />;
    case "signin":
      return <SigninStep status={status} />;
    case "repo":
      return <RepoStep status={status} reload={reload} installation={installation} />;
    case "profile":
      return <ProfileStep status={status} reload={reload} />;
    case "connect":
    case "done":
      return <ConnectStep status={status} />;
  }
}
