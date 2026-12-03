/** Who wrote something: a small colored badge per assistant, recognizable at a glance. */

import type { CSSProperties } from "react";

export interface Assistant {
  kind: "claude" | "code" | "chatgpt" | "gemini" | "codex" | "you" | "other";
  initials: string;
  color: string;
}

/** Recognizes the assistant from a connection's name and client name. */
export function assistantOf(...names: Array<string | null | undefined>): Assistant {
  const text = names.filter(Boolean).join(" ").toLowerCase();
  if (/claude[ -]?code|claude-code/.test(text)) return { kind: "code", initials: "</>", color: "var(--ai-code)" };
  if (/claude|anthropic/.test(text)) return { kind: "claude", initials: "Cl", color: "var(--ai-claude)" };
  if (/chatgpt|openai|\bgpt/.test(text)) return { kind: "chatgpt", initials: "GPT", color: "var(--ai-chatgpt)" };
  if (/gemini|google/.test(text)) return { kind: "gemini", initials: "Ge", color: "var(--ai-gemini)" };
  if (/codex/.test(text)) return { kind: "codex", initials: "Cx", color: "var(--text-secondary)" };
  if (/\bweb\b/.test(text)) return { kind: "you", initials: "Tu", color: "var(--accent)" };
  const words = text.replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).filter(Boolean);
  const initials = words.length ? (words[0]![0]! + (words[1]?.[0] ?? words[0]![1] ?? "")).toUpperCase() : "?";
  return { kind: "other", initials, color: "var(--text-tertiary)" };
}

export function AssistantBadge(props: { name?: string | null; client?: string | null; size?: number; title?: string }) {
  const assistant = assistantOf(props.name, props.client);
  const size = props.size ?? 28;
  const style = {
    "--badge-color": assistant.color,
    width: size,
    height: size,
    fontSize: assistant.initials.length > 2 ? size * 0.3 : size * 0.38,
  } as CSSProperties;
  return (
    <span className="badge" style={style} title={props.title ?? props.name ?? undefined} aria-hidden={props.title ? undefined : true}>
      {assistant.initials}
    </span>
  );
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
