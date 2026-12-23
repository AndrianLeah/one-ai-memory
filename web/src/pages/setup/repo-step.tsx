/** Step 2: the memory's repository. */

import { useState } from "react";
import { request, type Resource, type SetupStatus } from "../../api/index.ts";
import { Button, ErrorNote } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { recheckInstallation } from "../../installation.ts";
import { Footnote, InfoBox, StepHead } from "./pieces.tsx";
import { RepoAlerts } from "./repo-alerts.tsx";
import { RepoChoice } from "./repo-choice.tsx";
import { RepoTasks } from "./repo-tasks.tsx";
import type { Wizard } from "./steps.ts";
import type { InstallationReturn } from "./use-installation-return.ts";
import { useStepAction } from "./use-step-action.ts";

const CREATED_KEY = "oam-setup-repo-created";

/** That the owner opened GitHub to create the repository, kept for the visit: only a visual aid. */
function useCreated(): [boolean, () => void] {
  const [created, setCreated] = useState(() => {
    try {
      return sessionStorage.getItem(CREATED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const mark = () => {
    setCreated(true);
    try {
      sessionStorage.setItem(CREATED_KEY, "1");
    } catch {
      // not kept: the mark is back to "to do" after a reload
    }
  };
  return [created, mark];
}

export function RepoStep({ status, reload, installation }: { status: Wizard; reload: Resource<SetupStatus>["reload"]; installation: InstallationReturn }) {
  const t = useT();
  const action = useStepAction();
  const [created, markCreated] = useCreated();
  const error = action.error ?? installation.error;
  const send = (button: string, ask: () => Promise<unknown>) =>
    void action.run(button, async () => {
      await ask();
      await reload();
    });

  return (
    <>
      <StepHead n={2} title={t("setup.repo.title")} lede={t("setup.repo.lede")} />

      <RepoAlerts status={status} onCreate={markCreated} />

      {status.repoCandidates.length > 1 ? (
        <RepoChoice
          status={status}
          busy={action.busy === "repo"}
          disabled={!!action.busy}
          onChoose={(repo) => send("repo", () => request("POST /api/setup/repo", { body: { repo } }))}
        />
      ) : (
        <RepoTasks status={status} created={created} onCreate={markCreated} />
      )}

      <InfoBox title={t("setup.repo.whatTitle")}>{t("setup.repo.whatText")}</InfoBox>

      {error && <ErrorNote error={error} />}

      <div className="setup-foot">
        <div className="setup-notes">
          <Footnote>{t("setup.repo.auto")}</Footnote>
        </div>
        {/* The owner may come back from GitHub without its redirect: checking is always at hand. */}
        {status.signedIn && (
          <Button
            kind="ghost"
            busy={action.busy === "recheck" || installation.checking}
            disabled={!!action.busy}
            onClick={() => send("recheck", () => recheckInstallation(null))}
          >
            {t("setup.repo.recheck")}
          </Button>
        )}
      </div>
    </>
  );
}
