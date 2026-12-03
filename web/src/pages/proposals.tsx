/** Proposte: rules suggested by assistants, waiting for the owner's decision. */

import { Check, X } from "lucide-react";
import { useEffect, useState } from "react";
import { invalidate, type PendingProposal, type Proposals, request, useApi } from "../api.ts";
import { AssistantBadge } from "../assistants.tsx";
import { useSensitiveGuard } from "../components/sensitive.tsx";
import { Button, ErrorNote, Kbd, Loading, Segmented, toast } from "../components/ui.tsx";
import { noteHref, onLinkClick } from "../router.ts";
import { dayAndTime, shortDate } from "../time.ts";

type Tab = "pending" | "approved" | "discarded";

const monthName = new Intl.DateTimeFormat("it", { month: "long" }).format(new Date());

export function ProposalsPage() {
  const proposals = useApi<Proposals>("/api/proposals");
  const [tab, setTab] = useState<Tab>("pending");
  const data = proposals.data;
  const thisMonth = new Date().toISOString().slice(0, 7);
  const approvedThisMonth = data?.decided.filter((d) => d.decision === "approved" && d.date.startsWith(thisMonth)).length ?? 0;
  const discardedThisMonth = data?.decided.filter((d) => d.decision === "discarded" && d.date.startsWith(thisMonth)).length ?? 0;

  return (
    <div className="page-narrow">
      <header className="page-head">
        <div>
          <h1>Proposte</h1>
          <p className="page-lede">Gli assistenti non possono cambiare le tue regole globali: te le propongono qui, e decidi tu.</p>
        </div>
        <Segmented<Tab>
          label="Stato delle proposte"
          value={tab}
          onChange={setTab}
          options={[
            {
              value: "pending",
              label: (
                <>
                  In attesa {data && data.pending.length > 0 && <span className="count">{data.pending.length}</span>}
                </>
              ),
            },
            { value: "approved", label: "Approvate" },
            { value: "discarded", label: "Scartate" },
          ]}
        />
      </header>

      <div className="two-columns">
        <div className="stack">
          {proposals.error && <ErrorNote error={proposals.error} onRetry={proposals.reload} />}
          {!data && !proposals.error && <Loading />}
          {data && tab === "pending" && <PendingList pending={data.pending} />}
          {data && tab !== "pending" && <DecidedList data={data} decision={tab === "approved" ? "approved" : "discarded"} />}
        </div>

        <aside className="stack">
          <section className="card side-card">
            <h2 className="card-title">Le tue regole globali</h2>
            <p className="muted small">
              Stanno in{" "}
              <a href={noteHref("context.md")} onClick={onLinkClick} className="mono">
                context.md
              </a>{" "}
              e arrivano a ogni assistente. Solo tu puoi cambiarle.
            </p>
            {data && data.globalRules.length === 0 && <p className="muted small">Ancora nessuna regola.</p>}
            <ol className="rule-list">
              {data?.globalRules.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ol>
          </section>
          <div className="stat-row">
            <div className="stat stat-accent">
              <span className="stat-value">{approvedThisMonth}</span>
              <span className="stat-label">approvate a {monthName}</span>
            </div>
            <div className="stat">
              <span className="stat-value">{discardedThisMonth}</span>
              <span className="stat-label">scartate a {monthName}</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function PendingList({ pending }: { pending: PendingProposal[] }) {
  const [openId, setOpenId] = useState<string | null>(pending[0]?.id ?? null);
  useEffect(() => {
    if (!pending.some((p) => p.id === openId)) setOpenId(pending[0]?.id ?? null);
  }, [pending, openId]);

  if (pending.length === 0) {
    return (
      <section className="card empty-card">
        <h2 className="card-title">Nessuna proposta in attesa</h2>
        <p className="muted">
          Quando un assistente vorrà aggiungere o cambiare una regola protetta, la scriverà in proposte.md e la troverai qui.
        </p>
      </section>
    );
  }
  return (
    <>
      {pending.map((proposal) =>
        proposal.id === openId ? (
          <ProposalCard key={proposal.id} proposal={proposal} />
        ) : (
          <ProposalRow key={proposal.id} proposal={proposal} onOpen={() => setOpenId(proposal.id)} />
        ),
      )}
    </>
  );
}

function refresh(target?: string) {
  invalidate("/api/proposals", "/api/memory", "/api/history", `/api/file?path=${encodeURIComponent("proposte.md")}`);
  if (target) invalidate(`/api/file?path=${encodeURIComponent(target)}`);
}

async function discard(proposal: PendingProposal): Promise<void> {
  try {
    await request("POST", "/api/proposals/discard", { id: proposal.id });
    toast("Proposta scartata");
    refresh();
  } catch (e) {
    toast((e as Error).message, "danger");
    refresh();
  }
}

const proposalDate = (date: string) => (/^\d{4}-\d{2}-\d{2}$/.test(date) ? shortDate(`${date}T12:00:00`) : date);
const scopeOf = (p: PendingProposal) => (p.target === "context.md" ? "propone una regola globale" : `propone una regola per ${p.target}`);

function ProposalCard({ proposal }: { proposal: PendingProposal }) {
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
        toast(`Regola aggiunta a ${proposal.target}`, "success");
        refresh(proposal.target);
      }
    } catch (e) {
      toast((e as Error).message, "danger");
      refresh();
    } finally {
      setBusy(null);
    }
  };

  const reject = async () => {
    setBusy("discard");
    await discard(proposal);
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
          {proposal.when && <span className="tag">Quando: {proposal.when}</span>}
          {proposal.why && <span className="tag">Perché: {proposal.why}</span>}
        </p>
      )}
      <div className="preview">
        <p className="eyebrow">Così diventerà {proposal.target}</p>
        <ul className="preview-rules">
          {proposal.rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
          <li className="preview-added">
            <span aria-hidden>+</span>
            {editing ? (
              <textarea className="input" value={line} onChange={(e) => setLine(e.target.value)} rows={2} aria-label="Testo della regola" autoFocus />
            ) : (
              <span>{line}</span>
            )}
          </li>
        </ul>
        {proposal.rules.length === 0 && <p className="muted small">Sarà la prima regola della sezione «{proposal.section}».</p>}
      </div>
      {proposal.body && (
        <details className="proposal-source">
          <summary>Testo originale della proposta</summary>
          <pre>{proposal.body}</pre>
        </details>
      )}
      <footer className="proposal-foot">
        <span className="muted small shortcut-hint">
          <Kbd>A</Kbd> approva · <Kbd>S</Kbd> scarta
        </span>
        <div className="proposal-buttons">
          <Button kind="ghost" onClick={reject} busy={busy === "discard"} disabled={busy !== null}>
            Scarta
          </Button>
          <Button kind="secondary" onClick={() => setEditing(!editing)} disabled={busy !== null}>
            {editing ? "Fine" : "Modifica"}
          </Button>
          <Button kind="primary" onClick={approve} busy={busy === "approve"} disabled={busy !== null || line.trim().length < 3}>
            Approva
          </Button>
        </div>
      </footer>
      {guard.dialog}
    </article>
  );
}

function ProposalRow({ proposal, onOpen }: { proposal: PendingProposal; onOpen: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <article className="card proposal-row">
      <AssistantBadge name={proposal.author} size={30} />
      <div className="proposal-row-text">
        <p className="proposal-row-quote">“{proposal.rule}”</p>
        <p className="muted small">
          {proposal.author} · {proposalDate(proposal.date)}
          {proposal.when && ` · Quando: ${proposal.when}`}
        </p>
      </div>
      <Button
        kind="ghost"
        busy={busy}
        onClick={async () => {
          setBusy(true);
          await discard(proposal);
          setBusy(false);
        }}
      >
        Scarta
      </Button>
      <Button kind="secondary" onClick={onOpen}>
        Apri
      </Button>
    </article>
  );
}

function DecidedList({ data, decision }: { data: Proposals; decision: "approved" | "discarded" }) {
  const list = data.decided.filter((d) => d.decision === decision);
  if (list.length === 0) {
    return (
      <section className="card empty-card">
        <p className="muted">{decision === "approved" ? "Nessuna proposta approvata finora." : "Nessuna proposta scartata finora."}</p>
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
