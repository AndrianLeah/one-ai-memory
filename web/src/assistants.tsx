/** Who wrote something: a small colored badge per assistant, recognizable at a glance. */

import type { CSSProperties } from "react";
import { assistantOf } from "./who.ts";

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
