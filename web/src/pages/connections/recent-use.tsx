/** A connection's last two weeks: a bar a day in its ink, then what its chats did, in words. */

import { ArrowRight } from "lucide-react";
import type { CSSProperties } from "react";
import type { Connection } from "../../api/index.ts";
import { inkStyle } from "../../assistants.tsx";
import { tn, useT } from "../../i18n/index.ts";
import { hrefOf, onLinkClick } from "../../router.ts";

export function RecentUse({ connection }: { connection: Connection }) {
  const t = useT();
  const { label, clientName, activity, mode, chats: { chats, loaded, saved } } = connection;
  const active = activity.filter(Boolean).length;
  const max = Math.max(1, ...activity);
  return (
    <section className="access-part">
      <h2>{chats ? tn("app.connection.chats", chats) : t("app.connection.twoWeeks")}</h2>
      {active > 0 && (
        <div className="bars" role="img" aria-label={tn("app.connections.activeDays", active)} style={inkStyle(label, clientName)}>
          {activity.map((value, i) => (
            <span key={i} className={value ? "bar" : "bar bar-empty"} style={{ "--h": value / max } as CSSProperties} />
          ))}
        </div>
      )}
      {!chats && active === 0 && <p>{t("app.connection.noUse")}</p>}
      {chats > 0 && (
        <p>
          {loaded === chats ? t("app.connection.readAll") : loaded === 0 ? t("app.connection.readNone") : t("app.connection.readSome", { read: loaded, skipped: chats - loaded })}
          {mode === "write" && <> {saved ? t("app.connection.savedSome", { saved }) : t("app.connection.savedNone")}</>}
          {mode === "propose" && <> {saved ? t("app.connection.proposedSome", { saved }) : t("app.connection.proposedNone")}</>}
        </p>
      )}
      <a className="link-button" href={`${hrefOf({ page: "activity" })}#${encodeURIComponent(label)}`} onClick={onLinkClick}>
        {t("app.connection.changes", { name: label })} <ArrowRight size={15} aria-hidden />
      </a>
    </section>
  );
}
