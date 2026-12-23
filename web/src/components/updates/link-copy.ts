/** Linking the owner's copy of the project to the GitHub App, which turns one-click updates on. */

import { useEffect } from "react";
import { invalidate, refreshVersion, type SetupError, useMutation } from "../../api/index.ts";
import { type MessageKey, t } from "../../i18n/index.ts";
import { recheckInstallation, takeInstallationId } from "../../installation.ts";
import { hrefOf, navigate } from "../../router.ts";
import { toast } from "../../toast.ts";

/** What a recheck found wrong with the installation, said where updates are (the wizard says it in its own words). */
const LINK_ERRORS: Partial<Record<SetupError, MessageKey>> = {
  copy_check_failed: "app.update.link.checkFailed",
  too_many_repos: "app.update.link.tooMany",
  all_repos: "app.update.link.allRepos",
  memory_missing: "app.update.link.memoryMissing",
  no_repo: "app.update.link.memoryMissing",
  repo_public: "app.update.link.memoryMissing",
  wrong_install: "app.update.link.wrongInstall",
};

/**
 * Asks the server to look at the GitHub App's installation again (it finds the owner's copy
 * of the project among its repositories), then says whether one-click updates are on, or
 * what is wrong with the installation now.
 */
export function useLinkCopy() {
  const recheck = async (installationId: number | null) => {
    const setup = await recheckInstallation(installationId);
    invalidate("GET /api/settings", "GET /api/setup");
    return { setup, version: await refreshVersion() };
  };
  return useMutation(recheck, {
    done: ({ setup, version }) => {
      const problem = setup.mode === "wizard" && setup.error ? LINK_ERRORS[setup.error] : undefined;
      if (problem) toast(t(problem, { repo: setup.mode === "wizard" ? (setup.repo ?? "") : "" }), "danger");
      else if (version.updates.mode === "app") toast(t("app.update.linked"), "success");
      else toast(t("app.update.notLinked"), "danger");
    },
  });
}

/**
 * After the setup, GitHub comes back when the owner changes the app's repositories (adding their copy
 * of the project, for updates): the server checks that installation, and Settings shows the result.
 */
export function useInstallationReturn(): void {
  const { run } = useLinkCopy();
  useEffect(() => {
    const id = takeInstallationId();
    if (id === null) return;
    navigate(hrefOf({ page: "settings" }), { replace: true });
    void run(id);
    // Once, when the app opens: GitHub's answer is in the address the page was loaded from.
  }, []);
}
