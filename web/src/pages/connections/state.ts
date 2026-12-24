/** What a connection's last two weeks say of it. No React here. */

import type { Connection } from "../../api/index.ts";
import { type ClientId, clientOf } from "../../clients.ts";

/** It works, its chats start without the owner's rules, or nothing has used it yet. */
export type ConnectionState = "works" | "rules" | "unused";

export function stateOf({ chats: { chats, loaded }, lastUsed }: Pick<Connection, "chats" | "lastUsed">): ConnectionState {
  // One skip now and then is noise: the hint is for more than one chat in ten.
  if ((chats - loaded) * 10 > chats) return "rules";
  return lastUsed ? "works" : "unused";
}

/** The ones with something to do first, the rest as they come. */
export const toFixFirst = <T extends Pick<Connection, "chats" | "lastUsed">>(connections: readonly T[]): T[] =>
  [...connections].sort((a, b) => Number(stateOf(b) === "rules") - Number(stateOf(a) === "rules"));

/** The connect page's guide for the app behind a connection, when it can tell which. */
export const guideOf = (connection: Connection): ClientId | null =>
  connection.kind === "token" ? "cloud" : (clientOf(connection.label, connection.clientName)?.id ?? null);
