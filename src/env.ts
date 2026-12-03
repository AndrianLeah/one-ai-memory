import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider";

export interface Env {
  OAUTH_KV: KVNamespace;
  /** The web interface (web/, built into dist/web), served as static assets. */
  ASSETS?: Fetcher;
  /** Injected by OAuthProvider into the default (authorization) handler. */
  OAUTH_PROVIDER: OAuthHelpers;
  PUBLIC_URL: string;
  MEMORY_REPO: string;
  MEMORY_BRANCH: string;
  ALLOWED_GITHUB_USER_ID: string;
  /** Files and folders ("regole/") only the user may change. Unset: "context.md". Empty string: none. */
  PROTECTED_PATHS?: string;
  GITHUB_CLIENT_ID: string;
  GITHUB_CLIENT_SECRET: string;
  GITHUB_TOKEN: string;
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
