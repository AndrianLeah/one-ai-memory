/** Connections: the assistants the owner connected, what each may do and see, and the tokens for cloud agents. */

import { type Access, parseFolders, parseMode, saveAccess } from "../access.ts";
import type { Connection } from "../api-types.ts";
import { byteSize } from "../bytes.ts";
import { connectionNow, connectionsOf, endConnection, type OwnedConnection } from "../connections.ts";
import { HttpError } from "../errors.ts";
import { text } from "../http.ts";
import { MAX_NAME, saveName } from "../names.ts";
import { oneLine } from "../text.ts";
import { createToken, MAX_TOKENS, regenerateToken } from "../tokens.ts";
import { memoryContextText } from "../tools/context.ts";
import { activityOver, chatsOver, readUsage } from "../usage.ts";
import type { Handlers, WebRequest } from "./request.ts";

/** How far back Connections looks. */
const DAYS = 14;

const gone = () => new HttpError(404, "connectionGone");

async function connectionOf(web: WebRequest, id: unknown): Promise<OwnedConnection> {
  const found = (await connectionsOf(web.env, web.session.githubId)).find((connection) => connection.id === id);
  if (!found) throw gone();
  return found;
}

function nameOf(input: unknown): string {
  const label = oneLine(text(input), MAX_NAME);
  if (!label) throw new HttpError(400, "connectionNameEmpty");
  return label;
}

/** What the owner chose for a connection; a value that isn't one of the choices is refused. */
function accessOf(mode: unknown, folders: unknown): Access {
  const chosen = parseMode(mode);
  if (!chosen) throw new HttpError(400, "badRequest");
  try {
    return { mode: chosen, folders: parseFolders(folders) };
  } catch {
    throw new HttpError(400, "badRequest");
  }
}

function jsonOf(value: string | null): unknown {
  try {
    return value === null ? null : JSON.parse(value);
  } catch {
    throw new HttpError(400, "badRequest");
  }
}

export const connectionRoutes = {
  "GET /api/connections": async ({ env, session, rt }) => {
    const connections = await Promise.all(
      (await connectionsOf(env, session.githubId)).map(async (owned): Promise<Connection> => {
        const [now, usage] = await Promise.all([
          connectionNow(env.OAUTH_KV, owned),
          owned.connectionId ? readUsage(env.OAUTH_KV, owned.connectionId) : null,
        ]);
        return {
          id: owned.id,
          kind: owned.kind,
          ...now,
          clientName: owned.clientName,
          canWrite: owned.granted,
          createdAt: owned.createdAt,
          lastUsed: usage?.last ?? null,
          activity: activityOver(usage?.days, DAYS),
          chats: chatsOver(usage?.chats, DAYS),
          lastLoaded: usage?.lastLoaded ?? null,
        };
      }),
    );
    connections.sort((a, b) => (b.lastUsed ?? b.createdAt).localeCompare(a.lastUsed ?? a.createdAt));
    return { mcpUrl: `${rt.baseUrl}/mcp`, connections };
  },

  /** A token for a cloud agent (src/tokens.ts): the only time it leaves the server. */
  "POST /api/connections/tokens": async (web) => {
    const label = nameOf((await web.body()).label);
    const created = await createToken(web.env.OAUTH_KV, web.session, label);
    if (!created) throw new HttpError(400, "tooManyTokens", { max: String(MAX_TOKENS) });
    return { id: created.connectionId, label, token: created.token };
  },

  /**
   * A new token for a token connection whose agent lost its own: the old one stops working, the
   * connection (name, access, history) stays. Shown once, like a new token.
   */
  "POST /api/connections/regenerate": async (web) => {
    const { id, kind, connectionId } = await connectionOf(web, (await web.body()).id);
    const token = kind === "token" && connectionId ? await regenerateToken(web.env.OAUTH_KV, connectionId) : null;
    if (!token) throw gone();
    return { id, token };
  },

  "POST /api/connections/revoke": async (web) => {
    const connection = await connectionOf(web, (await web.body()).id);
    await endConnection(web.env, connection);
    return { revoked: connection.id };
  },

  /** A new name for a connection: shown here and written into its next commits. */
  "POST /api/connections/rename": async (web) => {
    const body = await web.body();
    const { id, connectionId } = await connectionOf(web, body.id);
    if (!connectionId) throw gone();
    const label = nameOf(body.label);
    await saveName(web.env.OAUTH_KV, connectionId, label);
    return { id, label };
  },

  /** What a connection may do and which notes it sees: never more than its consent granted. */
  "POST /api/connections/access": async (web) => {
    const body = await web.body();
    const { id, connectionId, granted } = await connectionOf(web, body.id);
    if (!connectionId) throw gone();
    const access = accessOf(body.mode, body.folders);
    if (access.mode !== "read" && !granted) throw new HttpError(400, "connectAgain");
    await saveAccess(web.env.OAUTH_KV, connectionId, access);
    return { id, ...access };
  },

  /** The text a connection receives from memory_context: as it would now, or with the access being chosen (mode, folders). */
  "GET /api/connections/preview": async (web) => {
    const { query, session, memory } = web;
    const connection = await connectionOf(web, query.get("id"));
    const now = await connectionNow(web.env.OAUTH_KV, connection);
    const chosen = query.has("mode") ? accessOf(query.get("mode"), jsonOf(query.get("folders"))) : now;
    const [store, settings, layout] = await Promise.all([memory.store(), memory.settings(), memory.layout()]);
    const preview = await memoryContextText(store, {
      githubId: session.githubId,
      login: session.login,
      label: now.label,
      clientName: connection.clientName,
      mode: connection.granted ? chosen.mode : "read",
      folders: chosen.folders,
      settings,
      layout,
      semantic: null,
    });
    return { text: preview, bytes: byteSize(preview) };
  },
} satisfies Partial<Handlers>;
