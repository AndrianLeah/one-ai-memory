/** Addresses outside the app: GitHub and Cloudflare. What the server sends is checked before it becomes a link. */

/** GitHub's list of the owner's app installations, when the server gives no direct link. */
export const INSTALLATIONS_URL = "https://github.com/settings/installations";

/** "owner/name" on GitHub, or null. */
export function repoName(value: string | null | undefined): string | null {
  return value && /^[A-Za-z0-9-]{1,100}\/[A-Za-z0-9._-]{1,100}$/.test(value) ? value : null;
}

export const repoUrl = (repo: string): string => `https://github.com/${repo}`;

/** A note's page on GitHub. */
export const fileUrl = (repo: string, branch: string, path: string): string =>
  `${repoUrl(repo)}/blob/${encodeURIComponent(branch)}/${path.split("/").map(encodeURIComponent).join("/")}`;

/** A commit's page on GitHub, when both look right. */
export function commitUrl(repo: string | null, sha: string | null): string | null {
  return repo && sha && /^[0-9a-f]{7,64}$/.test(sha) ? `${repoUrl(repo)}/commit/${sha}` : null;
}

/** Only links to GitHub open from the interface. */
export function githubUrl(value: string | null | undefined): string | null {
  return value && /^https:\/\/github\.com\//.test(value) ? value : null;
}

/** The installation id in https://github.com/settings/installations/<id>. */
export function installationIdOf(enableUrl: string | null): number | null {
  const match = enableUrl ? /\/installations\/(\d{1,15})\/?$/.exec(enableUrl) : null;
  return match ? Number(match[1]) : null;
}

/** The installation in the address GitHub comes back to (/?installation_id=<n>&setup_action=…), or null. */
export function installationIdIn(search: string): number | null {
  const id = new URLSearchParams(search).get("installation_id") ?? "";
  return /^[1-9]\d{0,14}$/.test(id) ? Number(id) : null;
}

/** Where a slow update sends the owner: the Worker's deployments in Cloudflare's dashboard (each build and its log). */
export function dashboardUrl(worker: string | null): string {
  return worker && /^[A-Za-z0-9][A-Za-z0-9_-]{0,62}$/.test(worker)
    ? `https://dash.cloudflare.com/?to=/:account/workers/services/view/${encodeURIComponent(worker)}/production/deployments`
    : "https://dash.cloudflare.com";
}
