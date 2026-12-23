/** Who wrote something: the owner, or an assistant with the badge of its app. No JSX: Node tests it (assistants.tsx draws it). */

import { type Client, clientOf } from "./clients.ts";
import { t } from "./i18n/translate.ts";

/** What a badge shows: the initials, readable on the color in both themes. */
export type Assistant = Pick<Client, "initials" | "color" | "ink">;

/** The client name of what the owner does in this app. */
const OWNER = "web";

/** The badge for a connection's name and the name its app gives itself. */
export function assistantOf(name?: string | null, client?: string | null): Assistant {
  if (client === OWNER) return { initials: t("app.assistant.youInitials"), color: "var(--accent)", ink: "var(--on-accent)" };
  const app = clientOf(name, client);
  if (app) return app;
  const words = `${name ?? ""} ${client ?? ""}`.replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).filter(Boolean);
  const initials = words.length ? (words[0]![0]! + (words[1]?.[0] ?? words[0]![1] ?? "")).toUpperCase() : "?";
  return { initials, color: "var(--text-tertiary)", ink: "var(--surface-paper)" };
}

/** The name to show for who made a change: `you` for the owner, else the connection's name. */
export const whoOf = (change: { client: string; label: string }, you: string): string => (change.client === OWNER ? you : change.label);
