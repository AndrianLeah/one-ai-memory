/** How a guide tells that its app is connected, and how often it looks. No React here: Node tests it. */

import type { Connection } from "../../../../src/api-types.ts";
import { type Check, type Client, clientOf, placesOf } from "../../clients.ts";

/** Each connection's last call when the guide opened, by id: what changed since may be the app being connected. */
export type Before = ReadonlyMap<string, string | null>;

/** The later of its last use, written every ten minutes at most, and its last chat to load the memory, written at once. */
const lastCall = ({ lastUsed, lastLoaded }: Connection): string | null => [lastUsed, lastLoaded].filter((time) => time !== null).sort().at(-1) ?? null;

export const lastCalls = (connections: readonly Connection[]): Before => new Map(connections.map((connection) => [connection.id, lastCall(connection)]));

/**
 * Whether a connection can be the guide's app: the same assistant, in any of its places. The name the app
 * connects with counts before the one its owner gave. `unknown` is the answer for an app we don't recognize.
 */
function fits(client: Client, connection: Connection, unknown: boolean): boolean {
  if (client.id === "other") return true;
  const app = clientOf(connection.clientName) ?? clientOf(connection.label);
  return app ? app === client || placesOf(client).includes(app) : unknown;
}

/** The connection that proves the guide's app works, or null: see Check in clients.ts. */
export function connectedOne(client: Client, kind: Check, connections: readonly Connection[], before: Before, tokenId: string | null): Connection | null {
  const proves = (connection: Connection): boolean => {
    if (kind === "token") return connection.id === tokenId && connection.lastUsed !== null;
    if (connection.kind !== "oauth") return false;
    if (kind === "new") return !before.has(connection.id) && fits(client, connection, true);
    const call = lastCall(connection);
    return call !== null && call !== before.get(connection.id) && fits(client, connection, false);
  };
  return connections.find(proves) ?? null;
}

const STOP_AFTER = 10 * 60_000;

/** The wait before the next look at the connections, by how long the check has run: null once it stops. About 40 KV lists a check. */
export function nextLook(elapsed: number): number | null {
  if (elapsed >= STOP_AFTER) return null;
  return elapsed < 60_000 ? 5_000 : 20_000;
}
