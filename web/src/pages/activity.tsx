/** Activity: every change to the memory, by the owner and the assistants, newest first. */

import { useEffect, useState } from "react";
import { type Change, type CommitDetail, invalidate, request, useApi } from "../api.ts";
import { ChangeRow, whoOf } from "../components/changes.tsx";
import { Button, ErrorNote, Loading, Segmented, toast } from "../components/ui.tsx";
import { getLang, t, useT } from "../i18n/index.ts";
import { navigate, noteHref } from "../router.ts";
import { shortDate } from "../time.ts";

const EVERYONE = "\u0000everyone";

export function ActivityPage() {
  const t = useT();
  const first = useApi<{ commits: Change[]; more: boolean }>("/api/activity");
  const [older, setOlder] = useState<Change[]>([]);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [who, setWho] = useState(EVERYONE);
  const [openSha, setOpenSha] = useState<string | null>(null);
  useEffect(() => {
    if (!first.data) return;
    setOlder([]);
    setPage(1);
    setMore(first.data.more);
  }, [first.data]);

  const you = t("app.you");
  const all = [...(first.data?.commits ?? []), ...older];
  const people = [...new Set(all.map((c) => whoOf(c, you)))];
  const shown = who === EVERYONE ? all : all.filter((c) => whoOf(c, you) === who);
  const days = groupByDay(shown);

  const loadOlder = async () => {
    setLoading(true);
    try {
      const next = await request<{ commits: Change[]; more: boolean }>("GET", `/api/activity?page=${page + 1}`);
      setOlder((list) => [...list, ...next.commits]);
      setPage(page + 1);
      setMore(next.more);
    } catch (e) {
      toast((e as Error).message, "danger");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-narrow">
      <header className="page-head">
        <div>
          <h1>{t("app.title.activity")}</h1>
          <p className="page-lede">{t("app.activity.lede")}</p>
        </div>
        {people.length > 1 && (
          <Segmented<string>
            label={t("app.activity.who")}
            value={who}
            onChange={setWho}
            options={[{ value: EVERYONE, label: t("app.activity.everyone") }, ...people.map((p) => ({ value: p, label: p }))]}
          />
        )}
      </header>

      {first.error && <ErrorNote error={first.error} onRetry={first.reload} />}
      {!first.data && !first.error && <Loading />}
      {first.data && all.length === 0 && (
        <section className="card empty-card">
          <p className="muted">{t("app.activity.empty")}</p>
        </section>
      )}
      <div className="activity">
        {days.map((day) => (
          <section key={day.key} className="card activity-day">
            <h2 className="card-title">{day.label}</h2>
            <ul className="changes">
              {day.changes.map((change) => (
                <ChangeRow
                  key={change.sha}
                  change={change}
                  when={timeOf(change.date)}
                  open={openSha === change.sha}
                  onToggle={() => setOpenSha(openSha === change.sha ? null : change.sha)}
                  actions={(detail) => <ChangeActions detail={detail} onUndone={() => setOpenSha(null)} />}
                />
              ))}
            </ul>
          </section>
        ))}
        {more && (
          <Button kind="ghost" busy={loading} onClick={loadOlder}>
            {t("app.activity.older")}
          </Button>
        )}
      </div>
    </div>
  );
}

/** Open the note it changed, or undo it (asked twice: it writes new commits). */
function ChangeActions({ detail, onUndone }: { detail: CommitDetail; onUndone: () => void }) {
  const t = useT();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const notes = detail.files.filter((f) => /\.md$/i.test(f.path) && f.status !== "removed");
  const undo = async () => {
    if (!confirm) return setConfirm(true);
    setBusy(true);
    try {
      await request("POST", "/api/revert", { sha: detail.sha });
      toast(t("app.activity.undone"), "success");
      invalidate("/api/activity", "/api/memory", "/api/history", "/api/file", "/api/proposals");
      onUndone();
    } catch (e) {
      toast((e as Error).message, "danger");
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {notes.length === 1 && (
        <Button kind="secondary" onClick={() => navigate(noteHref(notes[0]!.path))}>
          {t("app.activity.open")}
        </Button>
      )}
      {detail.parent && (
        <Button kind="ghost" className="btn-danger-text" busy={busy} onClick={undo}>
          {confirm ? t("app.activity.undoConfirm") : t("app.activity.undo")}
        </Button>
      )}
    </>
  );
}

function timeOf(iso: string): string {
  return new Intl.DateTimeFormat(getLang(), { hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

/** Today, yesterday, then the date: in the reader's time zone. */
function groupByDay(changes: Change[]): Array<{ key: string; label: string; changes: Change[] }> {
  const dayOf = (iso: string) => new Date(iso).toLocaleDateString("sv"); // YYYY-MM-DD, local
  const today = dayOf(new Date().toISOString());
  const yesterday = dayOf(new Date(Date.now() - 86_400_000).toISOString());
  const days = new Map<string, Change[]>();
  for (const change of changes) {
    const key = change.date ? dayOf(change.date) : "";
    days.set(key, [...(days.get(key) ?? []), change]);
  }
  return [...days].map(([key, list]) => ({
    key,
    label: key === today ? t("app.activity.today") : key === yesterday ? t("app.activity.yesterday") : shortDate(list[0]!.date),
    changes: list,
  }));
}
