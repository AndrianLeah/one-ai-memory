import type { CSSProperties } from "react";
import type { Client } from "../../clients.ts";

/** An app's initials in its assistant's color. */
export function ClientAvatar({ client, size }: { client: Client; size: number }) {
  // Initials in the label size (13), "</>" in the smallest (12), the "+" of another app in the body size.
  const fontSize = client.initials === "+" ? 16 : client.initials.length > 2 ? 12 : 13;
  const style = {
    "--avatar-bg": client.color,
    "--avatar-ink": client.ink,
    width: size,
    height: size,
    fontSize,
  } as CSSProperties;
  return (
    <span className={`client-avatar${client.color === "var(--surface-sunken)" ? " plain" : ""}`} style={style} aria-hidden>
      {client.initials}
    </span>
  );
}
