/** Proposals: rules suggested by assistants, waiting for the owner's decision. */

import { Check, X } from "lucide-react";
import { useEffect, useState } from "react";
import { invalidate, type PendingProposal, type Proposals, request, useApi } from "../api.ts";
import { AssistantBadge } from "../assistants.tsx";
import { useSensitiveGuard } from "../components/sensitive.tsx";
import { Button, ErrorNote, Kbd, Loading, Segmented, toast, withNodes } from "../components/ui.tsx";
import { t, useT } from "../i18n/index.ts";
import { noteHref, onLinkClick } from "../router.ts";
import { dayAndTime, shortDate, thisMonthName } from "../time.ts";

type Tab = "pending" | "approved" | "discarded";

const CONTEXT = "context.md";

export function ProposalsPage() {
  const t = useT();
  const proposals = useApi<Proposals>("/api/proposals");
  const [tab, setTab] = useState<Tab>("pending");
  const data = proposals.data;
  const thisMonth = new Date().toISOString().slice(0, 7);
  const approvedThisMonth = data?.decided.filter((d) => d.decision === "approved" && d.date.startsWith(thisMonth)).length ?? 0;
  const discardedThisMonth = data?.decided.filter((d) => d.decision === "discarded" && d.date.startsWith(thisMonth)).length ?? 0;
  const month = thisMonthName();

  return (
    <div className="page-narrow">
      <header className="page-head">
        <div>
          <h1>{t("app.title.proposals")}</h1>
          <p className="page-lede">{t("app.proposals.lede")}</p>
        </div>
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
      </header>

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
                  <a href={noteHref(CONTEXT)} onClick={onLinkClick} className="mono">
                    {CONTEXT}
                  </a>
                ),
              })}
            </p>
            {data && data.globalRules.length === 0 && <p className="muted small">{t("app.proposals.noRules")}</p>}
            <ol className="rule-list">
              {data?.globalRules.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ol>
          </section>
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
        </aside>
      </div>
    </div>
  );
}

function PendingList({ pending, proposalsFile }: { pending: PendingProposal[]; proposalsFile: string }) {
  const t = useT();
  const [openId, setOpenId] = useState<string | null>(pending[0]?.id ?? null);
  useEffect(() => {
    if (!pending.some((p) => p.id === openId)) setOpenId(pending[0]?.id ?? null);
  }, [pending, openId]);

  if (pending.length === 0) {
    return (
      <section className="card empty-card">
        <h2 className="card-title">{t("app.proposals.emptyTitle")}</h2>
        <p className="muted">{withNodes(t("app.proposals.emptyText"), { file: <span className="mono">{proposalsFile}</span> })}</p>
      </section>
    );
  }
  return (
    <>
      {pending.map((proposal) =>
        proposal.id === openId ? (
          <ProposalCard key={proposal.id} proposal={proposal} proposalsFile={proposalsFile} />
        ) : (
          <ProposalRow key={proposal.id} proposal={proposal} proposalsFile={proposalsFile} onOpen={() => setOpenId(proposal.id)} />
        ),
      )}
    </>
  );
}

function refresh(proposalsFile: string, target?: string) {
  invalidate("/api/proposals", "/api/memory", "/api/history", `/api/file?path=${encodeURIComponent(proposalsFile)}`);
  if (target) invalidate(`/api/file?path=${encodeURIComponent(target)}`);
}

async function discard(proposal: PendingProposal, proposalsFile: string): Promise<void> {
  try {
    await request("POST", "/api/proposals/discard", { id: proposal.id });
    toast(t("app.proposals.discarded"));
    refresh(proposalsFile);
  } catch (e) {
    toast((e as Error).message, "danger");
    refresh(proposalsFile);
  }
}

const proposalDate = (date: string) => (/^\d{4}-\d{2}-\d{2}$/.test(date) ? shortDate(`${date}T12:00:00`) : date);
const scopeOf = (p: PendingProposal) =>
  p.target === CONTEXT ? t("app.proposals.proposesGlobal") : t("app.proposals.proposesFor", { target: p.target });

function ProposalCard({ proposal, proposalsFile }: { proposal: PendingProposal; proposalsFile: string }) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [line, setLine] = useState(proposal.line);
  const [busy, setBusy] = useState<"approve" | "discard" | null>(null);
  const guard = useSensitiveGuard();

  const approve = async () => {
    setBusy("approve");
    try {
      const done = await guard.run((allowSensitive) =>
        request("POST", "/api/proposals/approve", {
          id: proposal.id,
          rule: line.trim() === proposal.line ? undefined : line.trim(),
          target: proposal.target,
          allowSensitive,
        }),
      );
      if (done) {
        toast(t("app.proposals.ruleAdded", { target: proposal.target }), "success");
        refresh(proposalsFile, proposal.target);
      }
    } catch (e) {
      toast((e as Error).message, "danger");
      refresh(proposalsFile);
    } finally {
      setBusy(null);
    }
  };

  const reject = async () => {
    setBusy("discard");
    await discard(proposal, proposalsFile);
    setBusy(null);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (editing || busy || event.ctrlKey || event.metaKey || event.altKey || document.querySelector("dialog[open]")) return;
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (event.key === "a") void approve();
      if (event.key === "s") void reject();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <article className="card proposal-card">
      <header className="proposal-head">
        <AssistantBadge name={proposal.author} size={30} />
        <span>
          <strong>{proposal.author}</strong> <span className="muted">{scopeOf(proposal)}</span>
        </span>
        <span className="muted small proposal-date">{proposalDate(proposal.date)}</span>
      </header>
      <blockquote className="proposal-quote">“{proposal.rule}”</blockquote>
      {(proposal.when || proposal.why) && (
        <p className="tags">
          {proposal.when && <span className="tag">{t("app.markdown.when", { value: proposal.when })}</span>}
          {proposal.why && <span className="tag">{t("app.markdown.why", { value: proposal.why })}</span>}
        </p>
      )}
      <div className="preview">
        <p className="eyebrow">{t("app.proposals.preview", { target: proposal.target })}</p>
        <ul className="preview-rules">
          {proposal.rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
          <li className="preview-added">
            <span aria-hidden>+</span>
            {editing ? (
              <textarea className="input" value={line} onChange={(e) => setLine(e.target.value)} rows={2} aria-label={t("app.proposals.ruleText")} autoFocus />
            ) : (
              <span>{line}</span>
            )}
          </li>
        </ul>
        {proposal.rules.length === 0 && <p className="muted small">{t("app.proposals.firstRule", { section: proposal.section })}</p>}
      </div>
      {proposal.body && (
        <details className="proposal-source">
          <summary>{t("app.proposals.original")}</summary>
          <pre>{proposal.body}</pre>
        </details>
      )}
      <footer className="proposal-foot">
        <span className="muted small shortcut-hint">{withNodes(t("app.proposals.shortcuts"), { approve: <Kbd>A</Kbd>, discard: <Kbd>S</Kbd> })}</span>
        <div className="proposal-buttons">
          <Button kind="ghost" onClick={reject} busy={busy === "discard"} disabled={busy !== null}>
            {t("app.proposals.discard")}
          </Button>
          <Button kind="secondary" onClick={() => setEditing(!editing)} disabled={busy !== null}>
            {editing ? t("app.common.done") : t("app.common.edit")}
          </Button>
          <Button kind="primary" onClick={approve} busy={busy === "approve"} disabled={busy !== null || line.trim().length < 3}>
            {t("app.proposals.approve")}
          </Button>
        </div>
      </footer>
      {guard.dialog}
    </article>
  );
}

function ProposalRow({ proposal, proposalsFile, onOpen }: { proposal: PendingProposal; proposalsFile: string; onOpen: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  return (
    <article className="card proposal-row">
      <AssistantBadge name={proposal.author} size={30} />
      <div className="proposal-row-text">
        <p className="proposal-row-quote">“{proposal.rule}”</p>
        <p className="muted small">
          {proposal.author} · {proposalDate(proposal.date)}
          {proposal.when && ` · ${t("app.markdown.when", { value: proposal.when })}`}
        </p>
      </div>
      <Button
        kind="ghost"
        busy={busy}
        onClick={async () => {
          setBusy(true);
          await discard(proposal, proposalsFile);
          setBusy(false);
        }}
      >
        {t("app.proposals.discard")}
      </Button>
      <Button kind="secondary" onClick={onOpen}>
        {t("app.proposals.open")}
      </Button>
    </article>
  );
}

function DecidedList({ data, decision }: { data: Proposals; decision: "approved" | "discarded" }) {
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
              <span className="muted small">{dayAndTime(d.date)}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
