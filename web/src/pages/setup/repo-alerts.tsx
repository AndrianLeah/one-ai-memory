/** Why the memory's repository can't be used yet, and what to do about it. */

import { ArrowUpRight } from "lucide-react";
import { NewTabLink, withNodes } from "../../components/ui.tsx";
import { tn, useT } from "../../i18n/index.ts";
import { INSTALLATIONS_URL } from "../../outside.ts";
import { Alert } from "./pieces.tsx";
import type { Wizard } from "./steps.ts";

export function RepoAlerts({ status, onCreate }: { status: Wizard; onCreate: () => void }) {
  const t = useT();
  const login = status.ownerLogin;
  switch (status.error) {
    case "repo_public":
      return (
        <Alert tone="warning" title={t("setup.repo.public.title")}>
          {status.publicRepos.length > 0 && (
            <>
              <p>{tn("setup.repo.public.text", status.publicRepos.length)}</p>
              <ul className="setup-repos">
                {status.publicRepos.map((repo) => (
                  <li key={repo}>
                    <code>{repo}</code>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p>
            {withNodes(t("setup.repo.public.fix"), {
              create: (
                <NewTabLink href={status.newRepoUrl} className="setup-link" onClick={onCreate}>
                  {t("setup.repo.public.create")}
                </NewTabLink>
              ),
            })}
          </p>
        </Alert>
      );
    case "no_repo":
      return (
        <Alert tone="warning" title={t("setup.repo.noRepo.title")}>
          <p>{t("setup.repo.noRepo.text")}</p>
        </Alert>
      );
    case "all_repos":
      return (
        <Alert tone="warning" title={t("setup.repo.allRepos.title")}>
          <p>{t("setup.repo.allRepos.text")}</p>
          <ol className="setup-howto">
            <li>
              {withNodes(t("setup.repo.allRepos.step1"), {
                open: (
                  <NewTabLink href={status.installationUrl ?? INSTALLATIONS_URL} className="setup-link">
                    {t("setup.repo.allRepos.open")}
                    <ArrowUpRight size={15} aria-hidden />
                  </NewTabLink>
                ),
              })}
            </li>
            <li>{t("setup.repo.allRepos.step2")}</li>
            <li>{t("setup.repo.allRepos.step3")}</li>
          </ol>
        </Alert>
      );
    case "wrong_install":
      return (
        <Alert tone="danger" title={t("setup.repo.wrongInstall.title")}>
          <p>{login ? t("setup.repo.wrongInstall.text", { login }) : t("setup.repo.wrongInstall.textAny")}</p>
        </Alert>
      );
    case "copy_check_failed":
      return (
        <Alert tone="warning" title={t("setup.repo.checkFailed.title")}>
          <p>{t("setup.repo.checkFailed.text")}</p>
        </Alert>
      );
    case "too_many_repos":
      return (
        <Alert tone="warning" title={t("setup.repo.tooMany.title")}>
          <p>{t("setup.repo.tooMany.text")}</p>
        </Alert>
      );
    default:
      return null;
  }
}
