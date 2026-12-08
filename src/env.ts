import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider";

export interface Env {
  OAUTH_KV: KVNamespace;
  /** Workers AI, for search by meaning (src/semantic.ts). Without it, search is by keyword only. */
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
   * Optional static Bearer token for POST /mcp, for headless or cloud agent sessions
   * (such as Codex cloud or Antigravity Remote Agents) that cannot run an interactive
   * OAuth flow. OAuth connections continue to work alongside it.
   */
  MEMORY_API_TOKEN?: string;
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
