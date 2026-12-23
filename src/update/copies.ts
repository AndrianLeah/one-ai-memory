/** The owner's copy of the project, told apart from the other repositories the app sees. */

import { fromUtf8, readAtMost } from "../bytes.ts";
import { GITHUB_API, type GithubFetch, githubHeaders } from "../github.ts";
import type { InstalledRepo } from "../githubapp.ts";
import { GITHUB_TIMEOUT_MS } from "./copy-repo.ts";
import { wranglerValues } from "./wrangler.ts";

/** package.json and wrangler.jsonc, read to recognise a copy of the project. */
const MAX_CONTENTS_BYTES = 256_000;


/** The repository is a copy of this project: its root has a package.json named "one-ai-memory" and a wrangler.jsonc. */
function isProjectCopy(packageJson: string | null, wrangler: string | null): boolean {
  if (packageJson === null || wrangler === null) return false;
  try {
    return (JSON.parse(packageJson) as { name?: unknown }).name === "one-ai-memory";
  } catch {
    return false;
  }
}

/**
 * Whether a repository the owner gave the app is a copy of this project (see
 * isProjectCopy). Returns the Worker name its wrangler.jsonc gives ("" when
 * none), or null for any other repository. Throws when GitHub doesn't answer:
 * the caller can't tell, and must not take the repository for something else.
 */
export async function detectCopy(repo: InstalledRepo, token: string, fetchImpl: GithubFetch): Promise<{ workerName: string } | null> {
  const raw = async (path: string): Promise<string | null> => {
    const response = await fetchImpl(`${GITHUB_API}/repos/${repo.fullName}/contents/${path}?ref=${encodeURIComponent(repo.defaultBranch)}`, {
      headers: githubHeaders(token, { Accept: "application/vnd.github.raw+json" }),
      signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`GitHub refused to read ${path} in ${repo.fullName} (${response.status}).`);
    return fromUtf8(await readAtMost(response.body, MAX_CONTENTS_BYTES));
  };
  const pkg = await raw("package.json");
  if (pkg === null) return null;
  try {
    if ((JSON.parse(pkg) as { name?: unknown }).name !== "one-ai-memory") return null;
  } catch {
    return null;
  }
  const wrangler = await raw("wrangler.jsonc");
  if (!isProjectCopy(pkg, wrangler)) return null;
  return { workerName: wranglerValues(wrangler!).name ?? "" };
}

/** Several copies: the one deployed at this address (its workers.dev hostname starts with the Worker name), else the first. */
export function pickCopy<T extends { workerName: string }>(copies: T[], hostname: string): T | undefined {
  const label = hostname.toLowerCase().endsWith(".workers.dev") ? hostname.split(".")[0]!.toLowerCase() : null;
  return copies.find((c) => label !== null && c.workerName.toLowerCase() === label) ?? copies[0];
}
