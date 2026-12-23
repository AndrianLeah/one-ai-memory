/** What every call to GitHub shares: the address, the headers, and who signs a commit. */

export const GITHUB_API = "https://api.github.com";
export const USER_AGENT = "one-ai-memory";

/** fetch, or a stand-in: tests and the demo pass an in-memory GitHub. */
export type GithubFetch = (input: string, init?: RequestInit) => Promise<Response>;

/** Never the bare global: called through an object, it would lose the `this` the runtime wants. */
export const globalFetch: GithubFetch = (input, init) => fetch(input, init);

export function githubHeaders(token: string | null, extra: Record<string, string> = {}): Headers {
  const headers = new Headers({ Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": USER_AGENT, ...extra });
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return headers;
}

/** A path inside a repository, for an address. */
export const encodePath = (path: string): string => path.split("/").map(encodeURIComponent).join("/");

export interface CommitAuthor {
  name: string;
  email: string;
}

/** The owner's commits, linked to their account by GitHub's own private address; `name` is the assistant's when it made them. */
export const ownerAuthor = (owner: { githubId: string; login: string }, name = owner.login): CommitAuthor => ({
  name,
  email: `${owner.githubId}+${owner.login}@users.noreply.github.com`,
});
