/** Who wrote something: a small colored badge per assistant, recognizable at a glance. */

import type { CSSProperties } from "react";
import { t } from "./i18n/index.ts";

export interface Assistant {
  kind: "claude" | "code" | "chatgpt" | "gemini" | "codex" | "you" | "other";
  initials: string;
  /** The circle. */
  color: string;
  /** The initials on it, readable in both themes. */
  ink: string;
}

/**
 * Colors per kind. The assistants' own colors are light enough for dark ink in
 * both themes; the accent has its own text color; the neutral ones are text
 * colors used as a background, so they take the paper color as ink.
 */
const COLORS: Record<Assistant["kind"], { color: string; ink: string }> = {
  claude: { color: "var(--ai-claude)", ink: "var(--brand-ink)" },
  code: { color: "var(--ai-code)", ink: "var(--brand-ink)" },
  chatgpt: { color: "var(--ai-chatgpt)", ink: "var(--brand-ink)" },
  gemini: { color: "var(--ai-gemini)", ink: "var(--brand-ink)" },
  codex: { color: "var(--text-primary)", ink: "var(--surface-paper)" },
  you: { color: "var(--accent)", ink: "var(--on-accent)" },
  other: { color: "var(--text-tertiary)", ink: "var(--surface-paper)" },
};

const make = (kind: Assistant["kind"], initials: string): Assistant => ({ kind, initials, ...COLORS[kind] });

/** Recognizes the assistant from a connection's name and client name. */
export function assistantOf(...names: Array<string | null | undefined>): Assistant {
  const text = names.filter(Boolean).join(" ").toLowerCase();
  if (/claude[ -]?code|claude-code/.test(text)) return make("code", "</>");
  if (/claude|anthropic/.test(text)) return make("claude", "Cl");
  if (/chatgpt|openai|\bgpt/.test(text)) return make("chatgpt", "GPT");
  if (/gemini|google/.test(text)) return make("gemini", "Ge");
  if (/codex/.test(text)) return make("codex", "Cx");
  if (/\bweb\b/.test(text)) return make("you", t("app.assistant.youInitials"));
  const words = text.replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).filter(Boolean);
  const initials = words.length ? (words[0]![0]! + (words[1]?.[0] ?? words[0]![1] ?? "")).toUpperCase() : "?";
  return make("other", initials);
}

export function AssistantBadge(props: { name?: string | null; client?: string | null; size?: number; title?: string }) {
  const assistant = assistantOf(props.name, props.client);
  const size = props.size ?? 28;
  const style = {
    "--badge-color": assistant.color,
    "--badge-ink": assistant.ink,
    width: size,
    height: size,
    fontSize: Math.max(12, Math.min(13, Math.round(size * 0.42))),
  } as CSSProperties;
  return (
    <span className="badge" style={style} title={props.title ?? props.name ?? undefined} aria-hidden={props.title ? undefined : true}>
      {assistant.initials}
    </span>
  );
}

/** The assistant's ink as `--ink`, for a rule beside what it wrote. */
export function inkStyle(name?: string | null, client?: string | null): CSSProperties {
  return { "--ink": assistantOf(name, client).color } as CSSProperties;
}

/** Overlapping badges, for "3 assistenti". */
export function BadgeStack(props: { people: Array<{ name: string; client?: string }>; size?: number }) {
  return (
    <span className="badge-stack">
      {props.people.map((person) => (
        <AssistantBadge key={`${person.name}|${person.client ?? ""}`} name={person.name} client={person.client} size={props.size} title={person.name} />
      ))}
    </span>
  );
}
