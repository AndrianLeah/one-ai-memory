/** A block to copy: a command, a configuration, a message to paste, a token shown once. */

import "../styles/connect.css"; // its look is there, and not every page with a Snippet shows the connect page
import { Check } from "lucide-react";
import { useId, useRef } from "react";
import { useCopy } from "../hooks.ts";
import { useT } from "../i18n/index.ts";
import { Button } from "./ui.tsx";

/**
 * Code (Geist Mono) or, with `prose`, a sentence to paste. `shown` is what the box says when the
 * copy holds more (a message followed by a whole AGENTS.md section).
 */
export function Snippet({ value, prose = false, primary = false, shown }: { value: string; prose?: boolean; primary?: boolean; shown?: string }) {
  const t = useT();
  const textId = useId();
  const text = useRef<HTMLParagraphElement & HTMLPreElement>(null);
  const { copied, copy } = useCopy(text);
  return (
    <div className={`client-snippet${prose ? " client-snippet-prose" : ""}`}>
      {prose ? (
        <p id={textId} ref={text} className="client-snippet-text">
          {shown ?? value}
        </p>
      ) : (
        <pre id={textId} ref={text} className="client-snippet-text">
          <code>{value}</code>
        </pre>
      )}
      {/* Described by the text it copies, so each button is told apart. */}
      <Button kind={primary ? "primary" : "secondary"} className="client-copy" aria-describedby={textId} onClick={() => void copy(value)}>
        {copied && <Check size={15} aria-hidden />}
        <span aria-live="polite">{copied ? t("connect.copied") : t("connect.copy")}</span>
      </Button>
    </div>
  );
}
