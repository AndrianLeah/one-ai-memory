/** Proposals: lines suggested by assistants (to add, change or remove), waiting for the owner's decision. */

import { Check, X } from "lucide-react";
import { Fragment, type KeyboardEvent as ReactKeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { invalidate, type PendingProposal, type ProposalKind, type Proposals, request, type RuleGroup, useApi } from "../api.ts";
import { AssistantBadge } from "../assistants.tsx";
import { useSensitiveGuard } from "../components/sensitive.tsx";
import { Button, Dialog, ErrorNote, Kbd, Loading, Segmented, toast, withNodes } from "../components/ui.tsx";
import { t, tn, useT } from "../i18n/index.ts";
import { noteHref, onLinkClick } from "../router.ts";
import { dayAndTime, shortDate, thisMonthName } from "../time.ts";

type Tab = "pending" | "approved" | "discarded";

const CONTEXT = "context.md";

export function ProposalsPage() {
  const t = useT();
  const proposals = useApi<Proposals>("/api/proposals");
  const [tab, setTab] = useState<Tab>("pending");
  const [importing, setImporting] = useState(false);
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
                  <a href={noteHref(CONTEXT)} onClick={onLinkClick} className="mono">
                    {CONTEXT}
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

const SOURCES = ["ChatGPT", "Claude", "Gemini", "Copilot"];

/** Memories pasted from another assistant become proposals for context.md, reviewed here one by one. */
function ImportDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const [source, setSource] = useState(SOURCES[0]!);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setText("");
  }, [open]);

  const send = async () => {
    setBusy(true);
    try {
      const result = await request<{ added: number; duplicates: number; sensitive: number }>("POST", "/api/import", { source, text });
      toast(
        [tn("app.import.added", result.added), result.duplicates && tn("app.import.duplicates", result.duplicates), result.sensitive && tn("app.import.sensitive", result.sensitive)]
          .filter(Boolean)
          .join(" · "),
        result.added ? "success" : undefined,
      );
      invalidate("/api/proposals", "/api/memory");
      onDone();
      onClose();
    } catch (e) {
      toast((e as Error).message, "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("app.import.title")}
      footer={
        <>
          <Button kind="ghost" onClick={onClose}>
            {t("app.common.cancel")}
          </Button>
          <Button kind="primary" busy={busy} disabled={!text.trim()} onClick={send}>
            {t("app.import.confirm")}
          </Button>
        </>
      }
    >
      <div className="form-stack">
        <label className="field">
          <span>{t("app.import.from")}</span>
          <select className="input" value={source} onChange={(e) => setSource(e.target.value)}>
            {SOURCES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
            <option value={t("app.import.other")}>{t("app.import.other")}</option>
          </select>
        </label>
        <label className="field">
          <span>{t("app.import.memories")}</span>
          <textarea className="input mono" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <p className="muted small">{t("app.import.help")}</p>
      </div>
    </Dialog>
  );
}

function PendingList({ pending, proposalsFile }: { pending: PendingProposal[]; proposalsFile: string }) {
  const t = useT();
  const [openId, setOpenId] = useState<string | null>(pending[0]?.id ?? null);
  const [discarding, setDiscarding] = useState<PendingProposal | null>(null);
  // Focus moves to the proposal that opens after the owner acts (Open, or deciding the one before),
  // not on arrival: its keyboard shortcuts work while focus is inside it.
  const [focusOpen, setFocusOpen] = useState(false);
  useEffect(() => {
    if (pending.some((p) => p.id === openId)) return;
    setOpenId(pending[0]?.id ?? null);
    if (openId !== null) setFocusOpen(true);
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
          <ProposalCard
            key={proposal.id}
            proposal={proposal}
            proposalsFile={proposalsFile}
            onDiscard={() => setDiscarding(proposal)}
            paused={discarding !== null}
            focus={focusOpen}
          />
        ) : (
          <ProposalRow
            key={proposal.id}
            proposal={proposal}
            onOpen={() => {
              setOpenId(proposal.id);
              setFocusOpen(true);
            }}
            onDiscard={() => setDiscarding(proposal)}
          />
        ),
      )}
      <DiscardDialog proposal={discarding} proposalsFile={proposalsFile} onClose={() => setDiscarding(null)} />
    </>
  );
}

function refresh(proposalsFile: string, target?: string) {
  invalidate("/api/proposals", "/api/memory", "/api/history", `/api/file?path=${encodeURIComponent(proposalsFile)}`);
  if (target) invalidate(`/api/file?path=${encodeURIComponent(target)}`);
}

/** Discarding asks why: the reason reaches every assistant, so they stop proposing it. */
function DiscardDialog({ proposal, proposalsFile, onClose }: { proposal: PendingProposal | null; proposalsFile: string; onClose: () => void }) {
  const t = useT();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (proposal) setReason("");
  }, [proposal]);

  const confirm = async () => {
    if (!proposal) return;
    setBusy(true);
    try {
      await request("POST", "/api/proposals/discard", { id: proposal.id, reason: reason.trim() || undefined });
      toast(t("app.proposals.discarded"));
      onClose();
    } catch (e) {
      toast((e as Error).message, "danger");
    } finally {
      setBusy(false);
      refresh(proposalsFile);
    }
  };

  return (
    <Dialog
      open={proposal !== null}
      onClose={onClose}
      title={t("app.proposals.discardTitle")}
      footer={
        <>
          <Button kind="ghost" onClick={onClose}>
            {t("app.common.cancel")}
          </Button>
          <Button kind="primary" busy={busy} onClick={confirm}>
            {t("app.proposals.discard")}
          </Button>
        </>
      }
    >
      <form
        className="form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          void confirm();
        }}
      >
        <label className="field">
          <span>{t("app.proposals.discardReason")}</span>
          <textarea
            className="input"
            rows={3}
            maxLength={200}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void confirm();
              }
            }}
            autoFocus
          />
        </label>
        <p className="muted small">{t("app.proposals.discardHelp")}</p>
      </form>
    </Dialog>
  );
}

const proposalDate = (date: string) => (/^\d{4}-\d{2}-\d{2}$/.test(date) ? shortDate(`${date}T12:00:00`) : date);

function actionOf(kind: ProposalKind, target: string): string {
  const global = target === CONTEXT;
  if (kind === "change") return global ? t("app.proposals.proposesChangeGlobal") : t("app.proposals.proposesChangeFor", { target });
  if (kind === "remove") return global ? t("app.proposals.proposesRemoveGlobal") : t("app.proposals.proposesRemoveFor", { target });
  return global ? t("app.proposals.proposesGlobal") : t("app.proposals.proposesFor", { target });
}

/** One line of the preview: its rule number (or a bullet), and how the proposal touches it. */
function PreviewLine({ n, text, mark }: { n: number | null; text: string; mark?: "removed" }) {
  return (
    <li className={mark === "removed" ? "preview-removed" : undefined}>
      <span className="preview-n" aria-hidden>
        {mark === "removed" ? "−" : (n ?? "•")}
      </span>
      <span>{text}</span>
    </li>
  );
}

function ProposalCard({
  proposal,
  proposalsFile,
  onDiscard,
  paused,
  focus,
}: {
  proposal: PendingProposal;
  proposalsFile: string;
  onDiscard: () => void;
  paused: boolean;
  /** Take the focus when it appears: the owner opened it, or decided the one before. */
  focus: boolean;
}) {
  const t = useT();
  const card = useRef<HTMLElement>(null);
  const headId = useId();
  useEffect(() => {
    if (focus) card.current?.focus({ preventScroll: true });
  }, [focus]);
  const [kind, setKind] = useState<ProposalKind>(proposal.kind);
  const [match, setMatch] = useState(proposal.match);
  const [group, setGroup] = useState(proposal.group);
  const [editing, setEditing] = useState(false);
  /** The owner's own wording, once they edit the line; until then it follows the section. */
  const [edited, setEdited] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const guard = useSensitiveGuard();

  const gone = kind !== "add" && !match;
  const shown: RuleGroup | undefined = proposal.groups.find((g) => g.path === (kind === "add" ? group : match?.path));
  // With When / Why among the rules, the text alone in any other list or table.
  const line = edited ?? (shown ? proposal.lines[shown.rules ? "rules" : "other"] : proposal.line);
  const canApprove = !busy && !gone && (kind === "remove" || line.trim().length >= 3);

  const approve = async () => {
    if (!canApprove) return;
    setBusy(true);
    try {
      const done = await guard.run((allowSensitive) =>
        request("POST", "/api/proposals/approve", {
          id: proposal.id,
          kind,
          // The line the preview shows is the line written.
          rule: kind === "remove" ? undefined : line.trim(),
          target: proposal.target,
          group: kind === "add" ? (group ?? undefined) : undefined,
          replaces: kind === "add" ? undefined : match?.text,
          allowSensitive,
        }),
      );
      if (done) {
        const key = kind === "add" ? "app.proposals.ruleAdded" : kind === "change" ? "app.proposals.ruleChanged" : "app.proposals.ruleRemoved";
        toast(t(key, { target: proposal.target }), "success");
        refresh(proposalsFile, proposal.target);
      }
    } catch (e) {
      toast((e as Error).message, "danger");
      refresh(proposalsFile);
    } finally {
      setBusy(false);
    }
  };

  // One-key shortcuts only while focus is inside this proposal (WCAG 2.1.4): a key pressed
  // elsewhere on the page, or by speech input, never decides a proposal.
  const approveKey = t("app.proposals.key.approve");
  const discardKey = t("app.proposals.key.discard");
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (paused || editing || busy || event.ctrlKey || event.metaKey || event.altKey || document.querySelector("dialog[open]")) return;
    if (target.closest("input, textarea, select, [contenteditable]")) return;
    const key = event.key.toLowerCase();
    if (key === approveKey) {
      event.preventDefault();
      void approve();
    } else if (key === discardKey) {
      event.preventDefault();
      onDiscard();
    }
  };

  const added = (
    <li className="preview-added">
      <span aria-hidden>+</span>
      {editing ? (
        <textarea className="input" value={line} onChange={(e) => setEdited(e.target.value)} rows={2} aria-label={t("app.proposals.ruleText")} autoFocus />
      ) : (
        <span>{line}</span>
      )}
    </li>
  );

  return (
    <article ref={card} className="card proposal-card" tabIndex={-1} aria-labelledby={headId} onKeyDown={onKeyDown}>
      <header className="proposal-head" id={headId}>
        <AssistantBadge name={proposal.author} size={32} />
        <span>
          <strong>{proposal.author}</strong> <span className="muted">{actionOf(kind, proposal.target)}</span>
        </span>
        <span className="muted small proposal-date">{proposalDate(proposal.date)}</span>
      </header>
      <blockquote className={`proposal-quote${kind === "remove" ? " proposal-quote-removed" : ""}`}>“{kind === "remove" && match ? match.text : proposal.rule}”</blockquote>
      {(proposal.when || proposal.why) && (
        <p className="tags">
          {proposal.when && kind !== "remove" && <span className="tag">{t("app.markdown.when", { value: proposal.when })}</span>}
          {proposal.why && <span className="tag">{t("app.markdown.why", { value: proposal.why })}</span>}
        </p>
      )}

      {kind === "add" && proposal.similar && (
        <div className="proposal-hint">
          <span>{t("app.proposals.similar", { n: proposal.similar.n, rule: proposal.similar.text })}</span>
          <Button
            kind="secondary"
            onClick={() => {
              setKind("change");
              setMatch(proposal.similar);
            }}
          >
            {t("app.proposals.changeInstead", { n: proposal.similar.n })}
          </Button>
        </div>
      )}
      {gone && (
        <div className="proposal-hint">
          <span>{t(kind === "change" ? "app.proposals.goneChange" : "app.proposals.goneRemove", { target: proposal.target })}</span>
          {kind === "change" && (
            <Button kind="secondary" onClick={() => setKind("add")}>
              {t("app.proposals.addInstead")}
            </Button>
          )}
        </div>
      )}

      {!gone && (
        <div className="preview">
          <p className="eyebrow">
            {t("app.proposals.preview", { target: proposal.target })}
            {kind !== "add" && match && ` › ${match.path}`}
          </p>
          {kind === "add" && proposal.groups.length > 0 && (
            <label className="preview-group">
              <span>{t("app.proposals.goesIn")}</span>
              <select className="input input-compact" value={group ?? ""} onChange={(e) => setGroup(e.target.value)}>
                {proposal.groups.map((g) => (
                  <option key={g.path} value={g.path}>
                    {g.path}
                  </option>
                ))}
              </select>
            </label>
          )}
          <ul className="preview-rules">
            {kind === "add" && (
              <>
                {shown?.items.map((item) => <PreviewLine key={`${item.n}-${item.text}`} n={item.n} text={item.text} />)}
                {added}
              </>
            )}
            {kind !== "add" &&
              shown?.items.map((item) =>
                item.text === match?.text ? (
                  <Fragment key="match">
                    <PreviewLine n={item.n} text={item.text} mark="removed" />
                    {kind === "change" && added}
                  </Fragment>
                ) : (
                  <PreviewLine key={`${item.n}-${item.text}`} n={item.n} text={item.text} />
                ),
              )}
          </ul>
          {kind === "add" && !shown && <p className="muted small">{t("app.proposals.firstRule", { section: proposal.section })}</p>}
        </div>
      )}

      {proposal.body && (
        <details className="proposal-source">
          <summary>{t("app.proposals.original")}</summary>
          <pre>{proposal.body}</pre>
        </details>
      )}
      <footer className="proposal-foot">
        <span className="muted small shortcut-hint">
          {withNodes(t("app.proposals.shortcuts"), { approve: <Kbd>{approveKey.toUpperCase()}</Kbd>, discard: <Kbd>{discardKey.toUpperCase()}</Kbd> })}
        </span>
        <div className="proposal-buttons">
          <Button kind="ghost" onClick={onDiscard} disabled={busy}>
            {t("app.proposals.discard")}
          </Button>
          {kind !== "remove" && (
            <Button kind="secondary" onClick={() => setEditing(!editing)} disabled={busy || gone}>
              {editing ? t("app.common.done") : t("app.common.edit")}
            </Button>
          )}
          <Button kind="primary" onClick={approve} busy={busy} disabled={!canApprove}>
            {t("app.proposals.approve")}
          </Button>
        </div>
      </footer>
      {guard.dialog}
    </article>
  );
}

function ProposalRow({ proposal, onOpen, onDiscard }: { proposal: PendingProposal; onOpen: () => void; onDiscard: () => void }) {
  const t = useT();
  const gone = proposal.kind !== "add" && !proposal.match;
  // The buttons say only "Discard" and "Open": the rule they act on describes them.
  const quoteId = useId();
  return (
    <article className="card proposal-row" aria-labelledby={quoteId}>
      <AssistantBadge name={proposal.author} size={32} />
      <div className="proposal-row-text">
        <p id={quoteId} className={`proposal-row-quote${proposal.kind === "remove" ? " proposal-quote-removed" : ""}`}>
          “{proposal.rule}”
        </p>
        <p className={`small ${gone ? "warning-text" : "muted"}`}>
          {proposal.author} · {proposal.kind === "add" ? proposalDate(proposal.date) : `${actionOf(proposal.kind, proposal.target)} · ${proposalDate(proposal.date)}`}
          {gone
            ? ` · ${t(proposal.kind === "change" ? "app.proposals.goneChange" : "app.proposals.goneRemove", { target: proposal.target })}`
            : proposal.when && ` · ${t("app.markdown.when", { value: proposal.when })}`}
        </p>
      </div>
      <Button kind="ghost" onClick={onDiscard} aria-describedby={quoteId}>
        {t("app.proposals.discard")}
      </Button>
      <Button kind="secondary" onClick={onOpen} aria-describedby={quoteId}>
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
