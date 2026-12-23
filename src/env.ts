import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider";
import type { MemoryKV } from "./kv.ts";

export interface Env {
  OAUTH_KV: KVNamespace;
  /** Workers AI, for search by meaning (src/semantic/). Without it, search is by keyword only. */
  AI?: Ai;
  /** The web interface (web/, built into dist/web), served as static assets. */
  ASSETS?: Fetcher;
  /** Injected by OAuthProvider into the default (authorization) handler. */
  OAUTH_PROVIDER: OAuthHelpers;
  /** GitHub login of the only person who may set up and use this memory (asked by the Deploy button). */
  OWNER_GITHUB_LOGIN?: string;
  /** Files and folders ("regole/") only the user may change. Unset: "context.md". Empty string: none. */
  PROTECTED_PATHS?: string;
  /** Optional: this server's public address. Unset: the address it is reached at. */
  PUBLIC_URL?: string;
  /**
   * "terminal" when deployed by `npm run setup` or `npm run update` (they pass it with
   * --var): there is no copy of the project on GitHub to update with one click. Never in
   * wrangler.jsonc, so a copy made by the Deploy button doesn't have it.
   */
  INSTALL_SOURCE?: string;
  // Manual setup only (an OAuth App and a fine-grained token instead of the wizard's GitHub App):
  MEMORY_REPO?: string;
  MEMORY_BRANCH?: string;
  ALLOWED_GITHUB_USER_ID?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  GITHUB_TOKEN?: string;
}

/** What says how this memory is set up (src/config.ts): the variables, and where the wizard's answers are. */
export type ConfigEnv = Partial<
  Pick<
    Env,
    | "PUBLIC_URL"
    | "MEMORY_REPO"
    | "MEMORY_BRANCH"
    | "GITHUB_TOKEN"
    | "ALLOWED_GITHUB_USER_ID"
    | "GITHUB_CLIENT_ID"
    | "GITHUB_CLIENT_SECRET"
    | "OWNER_GITHUB_LOGIN"
  >
> & { OAUTH_KV: MemoryKV };

/** What the web interface and the wizard need of it, so tests can pass their own KV and grants. */
export type WebEnv = ConfigEnv &
  Pick<Env, "PROTECTED_PATHS" | "INSTALL_SOURCE"> & {
    OAUTH_KV: MemoryKV;
    OAUTH_PROVIDER: Pick<OAuthHelpers, "listUserGrants" | "revokeGrant">;
  };

/** What one approved connection carries, encrypted inside its tokens. */
export interface AuthProps {
  githubId: string;
  login: string;
  /** Name the user gave this connection on the consent page, e.g. "Claude lavoro". */
  label: string;
  /** Name the client registered with (self-asserted), e.g. "Claude". */
  clientName: string;
  /** Random id of this connection, also in the grant metadata: links usage records to the grant. */
  connectionId?: string;
}

export const SCOPE_READ = "memory:read";
export const SCOPE_WRITE = "memory:write";
