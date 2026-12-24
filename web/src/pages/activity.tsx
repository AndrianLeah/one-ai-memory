/** Activity: every change to the memory, by the owner and the assistants, newest first. */

import { useState } from "react";
import { type CommitDetail, request, useApi, useMutation } from "../api/index.ts";
import { inkStyle } from "../assistants.tsx";
import { ChangeRow } from "../components/changes.tsx";
import { Button, ErrorNote, Loading, Segmented } from "../components/ui.tsx";
import { toast } from "../toast.ts";
import { whoOf } from "../who.ts";
import { useT } from "../i18n/index.ts";
import { byDay, NOTHING_LISTED, noteOf, olderPage, PAGE_SIZE, touchesNotes, withNewest, withOlder } from "../memory/changes.ts";
import { decoded } from "../route.ts";
import { navigate, noteHref } from "../router.ts";
import { clockTime } from "../time.ts";

const EVERYONE = "\u0000everyone";

export function ActivityPage() {
  const t = useT();
  const first = useApi("GET /api/activity");
  const [list, setList] = useState(NOTHING_LISTED);
  /** The first page as it was last put in the list: it is read again while older ones are open under it. */
  const [seen, setSeen] = useState<typeof first.data>();
  // An assistant's page links here with its name after "#": its changes only.
  const [who, setWho] = useState(() => decoded(location.hash.slice(1)) || EVERYONE);
  const [openSha, setOpenSha] = useState<string | null>(null);
  if (first.data && first.data !== seen) {
    setSeen(first.data);
    setList(withNewest(list, first.data));
  }

  const you = t("app.you");
  const all = list.commits;
  const people = [...new Set([...all.map((c) => whoOf(c, you)), ...(who === EVERYONE ? [] : [who])])];
  const client = (person: string) => all.find((c) => whoOf(c, you) === person)?.client;
  const shown = who === EVERYONE ? all : all.filter((c) => whoOf(c, you) === who);
  const days = byDay(shown);

  // `after` is the last change listed when the page is asked for: the list may have started again by the answer.
  const older = useMutation((_after: string) => request("GET /api/activity", { query: { page: olderPage(list, PAGE_SIZE) } }), {
    done: (next, after) => setList((current) => withOlder(current, next, after)),
  });

  return (
    <div className="page-wide">
      <header className="page-head">
        <div>
          <h1>{t("app.title.activity")}</h1>
          <p className="page-lede">{t("app.activity.lede")}</p>
        </div>
      </header>
      {people.length > 1 && (
        <Segmented<string>
          kind="tabs"
          label={t("app.activity.who")}
          value={who}
          onChange={setWho}
          options={[
            { value: EVERYONE, label: t("app.activity.everyone") },
            ...people.map((person) => ({
              value: person,
              label: (
                <>
                  <span className="ink-dot" style={inkStyle(person, client(person))} aria-hidden /> {person}
                </>
              ),
            })),
          ]}
        />
      )}

      {first.error && <ErrorNote error={first.error} onRetry={first.reload} />}
      {!first.data && !first.error && <Loading />}
      {first.data && shown.length === 0 && (
        <section className="card empty-card">
          <p className="muted">{t("app.activity.empty")}</p>
        </section>
      )}
      <div className="activity">
        {days.map((day) => (
          <section key={day.key} className="activity-day">
            <h2>{day.label}</h2>
            <ul className="changes">
              {day.changes.map((change) => (
                <ChangeRow
                  key={change.sha}
                  change={change}
                  when={clockTime(change.date)}
                  open={openSha === change.sha}
                  onToggle={() => setOpenSha(openSha === change.sha ? null : change.sha)}
                  actions={(detail) => <ChangeActions detail={detail} onUndone={() => setOpenSha(null)} />}
                />
              ))}
            </ul>
          </section>
        ))}
        {list.more && (
          <Button kind="ghost" busy={older.busy} onClick={() => void older.run(all.at(-1)!.sha)}>
            {t("app.activity.older")}
          </Button>
        )}
      </div>
    </div>
  );
}

/** Open the note it changed, or undo it (asked twice: it writes new commits). */
export function ChangeActions({ detail, onUndone }: { detail: CommitDetail; onUndone: () => void }) {
  const t = useT();
  const [confirm, setConfirm] = useState(false);
  const note = noteOf(detail);
  const revert = useMutation(() => request("POST /api/revert", { body: { sha: detail.sha } }), {
    changes: "memory",
    done() {
      toast(t("app.activity.undone"), "success");
      onUndone();
    },
    failed(error) {
      toast(error.message, "danger");
      setConfirm(false);
    },
  });
  const undo = () => {
    if (!confirm) return setConfirm(true);
    void revert.run();
  };
  return (
    <>
      {note !== null && (
        <Button kind="secondary" onClick={() => navigate(noteHref(note))}>
          {t("app.activity.open")}
        </Button>
      )}
      {touchesNotes(detail) && (
        <Button kind="ghost" className="btn-danger-text" busy={revert.busy} onClick={undo}>
          {confirm ? t("app.activity.undoConfirm") : t("app.activity.undo")}
        </Button>
      )}
    </>
  );
}
