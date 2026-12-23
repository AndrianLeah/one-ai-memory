import { Check, X } from "lucide-react";
import type { Proposals } from "../../api/index.ts";
import { useT } from "../../i18n/index.ts";
import { dayAndTime } from "../../time.ts";

/** What the owner already approved, or discarded and why. */
export function DecidedList({ data, decision }: { data: Proposals; decision: "approved" | "discarded" }) {
  const t = useT();
  const list = data.decided.filter((d) => d.decision === decision);
  if (list.length === 0) {
    return (
      <section className="card empty-card">
        <p className="muted">{decision === "approved" ? t("app.proposals.noneApproved") : t("app.proposals.noneDiscarded")}</p>
      </section>
    );
  }
  return (
    <section className="card decided">
      <ul>
        {list.map((d) => (
          <li key={d.sha}>
            <span className={`decided-icon ${decision}`} aria-hidden>
              {decision === "approved" ? <Check size={15} /> : <X size={15} />}
            </span>
            <span>
              <span className="decided-rule">{d.rule}</span>
              <span className="muted small">
                {dayAndTime(d.date)}
                {d.reason && ` · ${d.reason}`}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
