/** One request to the setup wizard, and what its steps share. */

import { installationToken, type Installation, type Runtime } from "../config.ts";
import type { WebEnv } from "../env.ts";
import { HttpError } from "../errors.ts";
import type { GithubFetch } from "../github.ts";
import { ownerAuthor } from "../github.ts";
import { commitMessage } from "../commits.ts";
import type { AppCredentials, AppOwner } from "../githubapp.ts";
import type { Lang } from "../layouts.ts";
import { readSession } from "../session.ts";
import { type CommitOptions, GitHubStore } from "../store.ts";

export interface SetupRequest {
  request: Request;
  url: URL;
  env: WebEnv;
  rt: Runtime;
  /** The interface's language. */
  lang: Lang;
  fetch: GithubFetch;
}

/** An installation whose memory repository is known: what the steps after the second one work on. */
export type ChosenInstallation = Installation & { app: AppCredentials; owner: AppOwner; installationId: number; repo: string };

export const isChosen = (inst: Installation): inst is ChosenInstallation => !!(inst.app && inst.owner && inst.installationId && inst.repo);

/** A copy of the installation to change and save: only for the signed-in owner. */
export async function ownerOnly({ request, env, rt }: SetupRequest): Promise<Installation> {
  const open = await readSession(request, env, rt.allowedUserId);
  if (!open || !rt.installation) throw new HttpError(401, "signIn", { signedOut: true });
  return { ...rt.installation };
}

/** The memory's repository, as the wizard writes to it. */
export async function memoryOf({ env, fetch }: SetupRequest, inst: ChosenInstallation): Promise<GitHubStore> {
  const token = await installationToken(env.OAUTH_KV, inst.app, inst.installationId, fetch, { fullName: inst.repo, id: inst.repoId });
  return new GitHubStore({ repo: inst.repo, branch: inst.branch ?? "main", token, cache: env.OAUTH_KV, fetch });
}

/** The commits the wizard makes for the owner: "via: <login> · setup". */
export const setupCommit = (owner: AppOwner, reason: string): CommitOptions => ({
  message: commitMessage(reason, { label: owner.login, client: "setup" }),
  author: ownerAuthor({ githubId: owner.id, login: owner.login }),
});
