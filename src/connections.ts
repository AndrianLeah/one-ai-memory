/**
 * The connections the owner manages: an assistant connected with OAuth (a grant), or a token for a
 * cloud agent (src/tokens.ts). What the owner decides later about one (its name, what it may do, the
 * notes it sees) is kept by its connection id and read here, for the assistants and for the web
 * interface alike.
 */

import { type AccessMode, effectiveMode, forgetAccess, readAccess } from "./access.ts";
import { type AuthProps, SCOPE_WRITE, type WebEnv } from "./env.ts";
import type { AppKV } from "./kv.ts";
import { forgetName, readName } from "./names.ts";
import { listTokens, revokeToken } from "./tokens.ts";
import { forgetUsage } from "./usage.ts";

/** The app's name for a connection made with a token. */
export const TOKEN_CLIENT = "Token";

/** What a connection was born with: from its consent page, or from the token the owner created. */
export interface Granted {
  /** Where its name, access and usage are kept; undefined for a grant from before connection ids. */
  connectionId: string | undefined;
  label: string;
  /** Whether it was granted writing. */
  granted: boolean;
}

/** What a connection is now: the name the owner gave it later, and never more than it was granted. */
export interface ConnectionNow {
  label: string;
  mode: AccessMode;
  /** The folders it sees; null: every note. */
  folders: string[] | null;
}

export async function connectionNow(kv: AppKV, { connectionId, label, granted }: Granted): Promise<ConnectionNow> {
  const [name, access] = await Promise.all([readName(kv, connectionId), readAccess(kv, connectionId)]);
  return { label: name || label || "AI", mode: effectiveMode(granted, access), folders: access?.folders ?? null };
}

export interface OwnedConnection extends Granted {
  kind: "oauth" | "token";
  id: string;
  clientName: string;
  createdAt: string;
  revoke: () => Promise<unknown>;
}

/** The owner's connections: grants first, then tokens. */
export async function connectionsOf(env: WebEnv, githubId: string): Promise<OwnedConnection[]> {
  const [grants, tokens] = await Promise.all([listGrants(env, githubId), listTokens(env.OAUTH_KV)]);
  return [
    ...grants.map((grant): OwnedConnection => {
      const { connectionId, label, clientName } = (grant.metadata ?? {}) as Partial<Pick<AuthProps, "connectionId" | "label" | "clientName">>;
      return {
        kind: "oauth",
        id: grant.id,
        connectionId: connectionId || undefined,
        label: label ?? "",
        clientName: clientName ?? "",
        granted: grant.scope.includes(SCOPE_WRITE),
        createdAt: new Date(grant.createdAt * 1000).toISOString(),
        revoke: () => env.OAUTH_PROVIDER.revokeGrant(grant.id, githubId),
      };
    }),
    ...tokens
      .filter((token) => token.githubId === githubId)
      .map(
        ({ connectionId, label, createdAt }): OwnedConnection => ({
          kind: "token",
          id: connectionId,
          connectionId,
          label,
          clientName: TOKEN_CLIENT,
          granted: true,
          createdAt,
          revoke: () => revokeToken(env.OAUTH_KV, connectionId),
        }),
      ),
  ];
}

/** Ends a connection and forgets what was kept about it. */
export async function endConnection(env: WebEnv, { connectionId, revoke }: OwnedConnection): Promise<void> {
  await revoke();
  const kv = env.OAUTH_KV;
  if (connectionId) await Promise.all([forgetUsage(kv, connectionId), forgetName(kv, connectionId), forgetAccess(kv, connectionId)]);
}

async function listGrants(env: WebEnv, githubId: string) {
  const grants = [];
  let cursor: string | undefined;
  do {
    const page = await env.OAUTH_PROVIDER.listUserGrants(githubId, { limit: 100, cursor });
    grants.push(...page.items);
    cursor = page.cursor;
  } while (cursor && grants.length < 1000);
  return grants;
}
