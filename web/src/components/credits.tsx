/**
 * Who made One AI Memory, and an honest invitation to star it on GitHub: a
 * link the owner chooses to open, never anything automatic.
 */

import { ArrowUpRight, Star } from "lucide-react";
import { useT } from "../i18n/index.ts";
import { withNodes } from "./ui.tsx";

const REPO = "https://github.com/AndrianLeah/one-ai-memory";
const AUTHOR = "https://github.com/AndrianLeah";
const LICENSE = `${REPO}/blob/main/LICENSE`;

function External({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

function StarButton({ label }: { label: string }) {
  return (
    <a className="btn btn-secondary star-btn" href={REPO} target="_blank" rel="noopener noreferrer">
      <Star size={16} aria-hidden />
      {label}
    </a>
  );
}

/** Under the last step of the setup wizard. */
export function StarInvite() {
  const t = useT();
  return (
    <aside className="star-invite" aria-label={t("app.credits.star")}>
      <p className="star-invite-text">{t("app.credits.invite")}</p>
      <StarButton label={t("app.credits.starShort")} />
      <p className="credits-line">
        {withNodes(t("app.credits.by"), { author: <External href={AUTHOR}>Andrian Leah</External> })} · {t("app.credits.openSource")}
      </p>
    </aside>
  );
}

/** At the bottom of the Version card in Settings. */
export function Credits() {
  const t = useT();
  return (
    <div className="credits">
      <p className="credits-line">
        {withNodes(t("app.credits.by"), { author: <External href={AUTHOR}>Andrian Leah</External> })} ·{" "}
        <External href={LICENSE}>{t("app.credits.license")}</External> ·{" "}
        <External href={REPO}>
          {t("app.credits.code")}
          <ArrowUpRight size={14} aria-hidden className="credits-arrow" />
        </External>
      </p>
      <StarButton label={t("app.credits.star")} />
    </div>
  );
}
