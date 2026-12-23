/** Proposals: lines suggested by assistants (to add, change or remove), waiting for the owner's decision. */

import { useState } from "react";
import { CONTEXT_FILE } from "../../../src/layouts.ts";
import { useApi } from "../api/index.ts";
import { Button, ErrorNote, Loading, Segmented, withNodes } from "../components/ui.tsx";
import { useT } from "../i18n/index.ts";
import { noteHref, onLinkClick } from "../router.ts";
import { localMonth, monthOf } from "../time.ts";
import { DecidedList } from "./proposals/decided-list.tsx";
import { ImportDialog } from "./proposals/import-dialog.tsx";
import { PendingList } from "./proposals/pending-list.tsx";

type Tab = "pending" | "approved" | "discarded";

export function ProposalsPage() {
  const t = useT();
  const proposals = useApi("GET /api/proposals");
  const [tab, setTab] = useState<Tab>("pending");
  const [importing, setImporting] = useState(false);
  const data = proposals.data;
  const thisMonth = localMonth();
  const decided = data?.decided.filter((d) => localMonth(d.date) === thisMonth) ?? [];
  const approvedThisMonth = decided.filter((d) => d.decision === "approved").length;
  const discardedThisMonth = decided.filter((d) => d.decision === "discarded").length;
  const month = monthOf(thisMonth) ?? thisMonth;

  return (
    <div className="page-narrow">
      <header className="page-head">
        <div>
          <h1>{t("app.title.proposals")}</h1>
          <p className="page-lede">{t("app.proposals.lede")}</p>
        </div>
        <span className="page-head-actions">
          <Button kind="secondary" onClick={() => setImporting(true)}>
            {t("app.import.open")}
          </Button>
          <Segmented<Tab>
            label={t("app.proposals.status")}
            value={tab}
            onChange={setTab}
            options={[
              {
                value: "pending",
                label: (
                  <>
                    {t("app.proposals.tab.pending")} {data && data.pending.length > 0 && <span className="count">{data.pending.length}</span>}
                  </>
                ),
              },
              { value: "approved", label: t("app.proposals.tab.approved") },
              { value: "discarded", label: t("app.proposals.tab.discarded") },
            ]}
          />
        </span>
      </header>
      <ImportDialog open={importing} onClose={() => setImporting(false)} onDone={() => setTab("pending")} />

      <div className="two-columns">
        <div className="stack">
          {proposals.error && <ErrorNote error={proposals.error} onRetry={proposals.reload} />}
          {!data && !proposals.error && <Loading />}
          {data && tab === "pending" && <PendingList pending={data.pending} proposalsFile={data.proposalsFile} />}
          {data && tab !== "pending" && <DecidedList data={data} decision={tab === "approved" ? "approved" : "discarded"} />}
        </div>

        <aside className="stack">
          <section className="card side-card">
            <h2 className="card-title">{t("app.proposals.globalRules")}</h2>
            <p className="muted small">
              {withNodes(t("app.proposals.globalRulesText"), {
                file: (
                  <a href={noteHref(CONTEXT_FILE)} onClick={onLinkClick} className="mono">
                    {CONTEXT_FILE}
                  </a>
                ),
              })}
            </p>
            {data && !data.globalGroups.some((g) => g.items.length) && <p className="muted small">{t("app.proposals.noRules")}</p>}
            {data?.globalGroups
              .filter((group) => group.items.length)
              .map((group) => (
                <div key={group.path} className="rule-group">
                  {group.path.includes(" › ") && <h3 className="eyebrow">{group.path.split(" › ").pop()}</h3>}
                  <ol className="rule-list" start={group.items[0]?.n ?? 1}>
                    {group.items.map((rule) => (
                      <li key={`${rule.n}-${rule.text}`}>{rule.text}</li>
                    ))}
                  </ol>
                </div>
              ))}
          </section>
          {data && (
            <div className="stat-row">
              <div className="stat stat-accent">
                <span className="stat-value">{approvedThisMonth}</span>
                <span className="stat-label">{t("app.proposals.approvedIn", { month })}</span>
              </div>
              <div className="stat">
                <span className="stat-value">{discardedThisMonth}</span>
                <span className="stat-label">{t("app.proposals.discardedIn", { month })}</span>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
