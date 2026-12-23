/** The wizard's small building blocks: a step's mark and heading, its boxes and footnotes. */

import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "../../i18n/index.ts";

export function Mark({ n, done }: { n: number; done: boolean }) {
  return (
    <span className="setup-mark" aria-hidden>
      {done ? <Check size={12} strokeWidth={3} /> : n}
    </span>
  );
}

export function StepHead({ n, title, lede }: { n: number; title: string; lede: string }) {
  const t = useT();
  return (
    <header className="setup-head">
      <p className="eyebrow eyebrow-accent">{t("setup.eyebrow", { n })}</p>
      <h2 className="setup-title">{title}</h2>
      <p className="setup-lede">{lede}</p>
    </header>
  );
}

export function InfoBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="setup-info">
      <h3>{title}</h3>
      <p>{children}</p>
    </section>
  );
}

export function Alert({ tone, title, children }: { tone: "warning" | "danger"; title: string; children: ReactNode }) {
  return (
    <section className={`setup-alert setup-alert-${tone}`} role="alert">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

export function Footnote({ muted = false, children }: { muted?: boolean; children: ReactNode }) {
  return (
    <p className={`setup-footnote${muted ? " is-muted" : ""}`}>
      <span className="setup-dot" aria-hidden />
      <span>{children}</span>
    </p>
  );
}
