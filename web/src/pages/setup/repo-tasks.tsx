/** The two things to do on GitHub: create the repository, then give the app access to it. */

import { ArrowUpRight } from "lucide-react";
import { NewTabLink, Tag } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { Mark } from "./pieces.tsx";
import type { Wizard } from "./steps.ts";

/** The name github.com/new is prefilled with. */
function suggestedName(newRepoUrl: string): string | null {
  try {
    return new URL(newRepoUrl).searchParams.get("name");
  } catch {
    return null;
  }
}

export function RepoTasks({ status, created, onCreate }: { status: Wizard; created: boolean; onCreate: () => void }) {
  const t = useT();
  const repoName = suggestedName(status.newRepoUrl);
  // Once the repository exists (or GitHub already answered), giving access is what is left.
  const installNext = created || !!status.error;
  return (
    <ol className="setup-tasks">
      <li className={`setup-task is-${created ? "done" : installNext ? "todo" : "current"}`}>
        <Mark n={1} done={created} />
        <div className="setup-task-text">
          <h3>{t("setup.repo.create.title")}</h3>
          <p>{created && repoName ? t("setup.repo.create.done", { name: repoName }) : t("setup.repo.create.hint")}</p>
        </div>
        <div className="setup-task-action">
          {created ? (
            <Tag tone="success">{t("setup.repo.doneTag")}</Tag>
          ) : (
            <NewTabLink href={status.newRepoUrl} className={`btn ${installNext ? "btn-secondary" : "btn-primary"}`} onClick={onCreate}>
              {t("setup.repo.openGithub")}
              <ArrowUpRight size={16} aria-hidden />
            </NewTabLink>
          )}
        </div>
      </li>
      <li className={`setup-task is-${installNext ? "current" : "todo"}`}>
        <Mark n={2} done={false} />
        <div className="setup-task-text">
          <h3>{t("setup.repo.install.title")}</h3>
          <p>{t("setup.repo.install.hint")}</p>
        </div>
        {status.installUrl && (
          <div className="setup-task-action">
            {/* Same tab: GitHub sends the browser back to / once the app is installed. */}
            <a href={status.installUrl} className={`btn ${installNext ? "btn-primary" : "btn-secondary"}`}>
              {t("setup.repo.openGithub")}
              <ArrowUpRight size={16} aria-hidden />
            </a>
          </div>
        )}
      </li>
    </ol>
  );
}
