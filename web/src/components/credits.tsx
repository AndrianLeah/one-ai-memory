/**
 * Who made One AI Memory, and an honest invitation to star it on GitHub: a
 * link the owner chooses to open, never anything automatic.
 */

import { ArrowUpRight, Star } from "lucide-react";
import { useT } from "../i18n/index.ts";
import { Engraving, NewTabLink, withNodes } from "./ui.tsx";

const REPO = "https://github.com/AndrianLeah/one-ai-memory";
const AUTHOR = "https://github.com/AndrianLeah";
const LICENSE = `${REPO}/blob/main/LICENSE`;

function StarButton({ label }: { label: string }) {
  return (
    <NewTabLink className="btn btn-secondary star-btn" href={REPO}>
      <Star size={16} aria-hidden />
      {label}
    </NewTabLink>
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
        {withNodes(t("app.credits.by"), { author: <NewTabLink href={AUTHOR}>Andrian Leah</NewTabLink> })} · {t("app.credits.openSource")}
      </p>
    </aside>
  );
}

/** At the end of Settings, with the squirrel. */
export function Credits() {
  const t = useT();
  return (
    <footer className="credits">
      <div>
        <p className="credits-by">{withNodes(t("app.credits.by"), { author: <NewTabLink href={AUTHOR}>Andrian Leah</NewTabLink> })}</p>
        <p className="credits-line">
          <NewTabLink href={LICENSE}>{t("app.credits.license")}</NewTabLink> ·{" "}
          <NewTabLink href={REPO}>
            {t("app.credits.code")}
            <ArrowUpRight size={14} aria-hidden className="credits-arrow" />
          </NewTabLink>
        </p>
        <StarButton label={t("app.credits.star")} />
      </div>
      <Engraving of="squirrel" />
    </footer>
  );
}
