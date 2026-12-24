/** What the Assistants pages say of a connection, in the interface language. No React here. */

import type { Connection } from "../../api/index.ts";
import { t, tn } from "../../i18n/translate.ts";
import { ago, shortDate } from "../../time.ts";
import { stateOf } from "./state.ts";

export const MODE_LABEL = {
  write: "app.access.write",
  propose: "app.access.propose",
  read: "app.access.read",
} as const;

/** "Usato 3 ore fa". */
export const usedLine = ({ lastUsed }: Connection): string => (lastUsed ? t("app.connections.used", { when: ago(lastUsed) }) : t("app.connections.neverUsed"));

/** "5 delle ultime 11 chat non hanno letto le tue regole." */
export function skippedLine({ chats: { chats, loaded } }: Connection): string {
  return loaded === 0 ? t("app.connections.skippedAll") : tn("app.connections.skipped", chats - loaded, { chats });
}

/** The page's opening line: "5 funzionano. ChatGPT ha bisogno di un passo." */
export function summaryOf(connections: readonly Connection[]): string {
  if (!connections.length) return t("app.connections.connectText");
  const toFix = connections.filter((connection) => stateOf(connection) === "rules");
  const working = connections.filter((connection) => stateOf(connection) === "works").length;
  const parts = [
    working > 0 && tn("app.connections.working", working),
    toFix.length === 1 ? t("app.connections.oneToFix", { name: toFix[0]!.label }) : toFix.length > 1 && tn("app.connections.toFix", toFix.length),
  ].filter(Boolean);
  return parts.length ? parts.join(" ") : t("app.connections.lede");
}

/** What the page of one says under its name: its app, since when, its last use. */
export function aboutLine(connection: Connection): string {
  // A token has no app of its own: "Token" stands where an OAuth connection names its app.
  const app =
    connection.kind === "token" ? t("app.connections.token") : connection.clientName && connection.clientName !== connection.label ? connection.clientName : null;
  return [app, t("app.connections.connectedOn", { date: shortDate(connection.createdAt) }), usedLine(connection)].filter(Boolean).join(" · ");
}
