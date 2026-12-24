/** The two pieces Settings is made of: a section with its drawing, and a row with what it sets. */

import { type ComponentProps, type ReactNode, useId } from "react";
import { Engraving } from "../../components/ui.tsx";

export function SettingsSection({ title, drawing, children }: { title: string; drawing: ComponentProps<typeof Engraving>["of"]; children: ReactNode }) {
  const titleId = useId();
  return (
    <section className="settings-section" aria-labelledby={titleId}>
      <header>
        <Engraving of={drawing} />
        <h2 id={titleId}>{title}</h2>
      </header>
      <div>{children}</div>
    </section>
  );
}

/** A name and a line of explanation on the left, the control on the right (under them on a phone with `stack`). */
export function Setting({ title, titleId, text, stack = false, children }: { title: ReactNode; titleId?: string; text?: ReactNode; stack?: boolean; children?: ReactNode }) {
  return (
    <div className={`setting${stack ? " setting-stack" : ""}`}>
      <div className="setting-text">
        <h3 id={titleId}>{title}</h3>
        {text}
      </div>
      {children && <div className="setting-control">{children}</div>}
    </div>
  );
}
