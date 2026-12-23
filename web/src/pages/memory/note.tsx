/** One note: read, edited as a whole or a line at a time, moved, archived, and taken back to an earlier version. */

import { useEffect, useMemo, useRef, useState } from "react";
import { CONTEXT_FILE } from "../../../../src/layouts.ts";
import { taskNames } from "../../../../src/sections.ts";
import { inProjects, isArchived, isJournal, isLessons, isTemplate } from "../../../../src/vocabulary.ts";
import { ApiError, type MemoryIndex, useApi } from "../../api/index.ts";
import { BadgeStack } from "../../assistants.tsx";
import { useLeaveGuard } from "../../components/leave.tsx";
import { useSensitiveGuard } from "../../components/sensitive.tsx";
import { Button, ErrorNote, Loading } from "../../components/ui.tsx";
import { tn, useT } from "../../i18n/index.ts";
import { describeNote, groupName } from "../../library.ts";
import { MarkdownView, type NoteEdit, NoteEditContext, NotePlaceContext } from "../../markdown.tsx";
import { noteQueue } from "../../memory/queue.ts";
import { openEditor } from "../../memory/saving.ts";
import { titleFromMarkdown } from "../../note-tree.ts";
import { leaveFirst, navigate, noteHref } from "../../router.ts";
import { ago } from "../../time.ts";
import { toast } from "../../toast.ts";
import { whoOf } from "../../who.ts";
import { Editor } from "./editor.tsx";
import { HistoryDialog } from "./history-dialog.tsx";
import { useMemoryLang } from "./memory-lang.ts";
import { MoveDialog } from "./move-dialog.tsx";
import { Notebook } from "./notebook.tsx";
import { NoteAside } from "./note-aside.tsx";
import { noteNow } from "./note-now.ts";
import { RuleForm } from "./rule-form.tsx";
import { useStepTicks } from "./step-ticks.ts";
import { useArchive } from "./use-archive.ts";
import type { Caret } from "./use-caret.ts";
import { useOutline } from "./use-outline.ts";
import { useWriting } from "./use-writing.ts";

export function Note({
  path,
  index,
  edit,
}: {
  path: string;
  index: MemoryIndex | undefined;
  /** Opens straight in the editor: a note that was just made. */
  edit: boolean;
}) {
  const t = useT();
  const { files = [], proposals = 0, proposalsFile = "" } = index ?? {};
  const entry = files.find((one) => one.path === path);
  const latest = useApi("GET /api/file", { path });
  const history = useApi("GET /api/history", { path, limit: 30 });

  // ---- what is being written ----
  const lang = useMemoryLang(proposalsFile);
  const { writing, form, unsaved } = useWriting(path, latest, { edit, lang });
  const editor = form?.kind === "editor" ? form : null;
  const rule = form?.kind === "rule" ? form : null;
  const file = rule?.file ?? latest.data;
  const ticks = useStepTicks();
  const steps = useMemo(() => taskNames(file?.content ?? ""), [file?.content]);
  const stepOn = (line: number) => ({ path, line, text: steps.get(line) ?? "" });
  const guard = useSensitiveGuard();
  const caret = useRef<Caret | null>(null);
  // Why the rule being written isn't saved: said until its form is gone, however it goes.
  const refusal = useRef<(() => void) | null>(null);
  useEffect(() => () => refusal.current?.(), [rule?.id]);
  const lines: NoteEdit | null = file
    ? {
        editing: rule?.place ?? null,
        setEditing: (place) => leaveFirst(() => writing.openRule(place, file)),
        asked: (line) => ticks.asked(stepOn(line)),
        toggleTask: (line, done) => void ticks.tick({ ...stepOn(line), version: file.version, done }),
        ruleForm: () => rule && <RuleForm key={rule.id} writing={writing} form={rule} caret={caret} refusal={refusal} lang={lang} run={guard.run} />,
      }
    : null;
  /** The editor waits for a change of ours that is on its way. */
  const [opening, setOpening] = useState(false);
  const pressEdit = async () => {
    if (!latest.data) return;
    setOpening(true);
    try {
      await openEditor(latest.data, { writing, queue: noteQueue, read: () => noteNow(path) });
    } catch (error) {
      toast((error as Error).message, "danger");
    }
    setOpening(false);
  };

  // ---- what can be done with the note ----
  const [historyOpen, setHistoryOpen] = useState(false);
  const [moving, setMoving] = useState(false);
  const archived = isArchived(path);
  const archive = useArchive(lang, (there) => navigate(noteHref(there)));

  // ---- what the page says about it ----
  const place = useMemo(() => ({ path, paths: new Set(files.map((one) => one.path)) }), [path, index]);
  const article = useRef<HTMLDivElement>(null);
  const outline = useOutline(article, editor ? undefined : file?.content);
  const shown = entry ? describeNote(entry, proposals, proposalsFile) : null;
  const title = (file && titleFromMarkdown(file.content)) ?? shown?.title ?? path;
  const leaving = useLeaveGuard(writing, unsaved, title);
  useEffect(() => {
    document.title = `${title} · One AI Memory`;
  }, [title]);
  const commits = history.data?.commits ?? [];
  const you = t("app.you");
  const authors = useMemo(() => {
    const clients = new Map<string, string>();
    for (const change of commits) {
      const who = whoOf(change, you);
      if (!clients.has(who)) clients.set(who, change.client);
    }
    return [...clients].map(([name, client]) => ({ name, client }));
  }, [history.data, you]);
  const updated = entry?.updated ?? commits[0]?.date ?? null;
  const notFound = latest.error instanceof ApiError && latest.error.status === 404;

  const body = () => {
    if (editor) return <Editor key={editor.id} writing={writing} form={editor} />;
    if (file) {
      return (
        <div className="note-body">
          <p className="eyebrow eyebrow-accent">
            {[shown?.kind ?? t("app.memory.note"), file.protected && t("app.note.protected"), updated && t("app.note.updated", { when: ago(updated) })]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="prose" ref={article} id="note-title">
            <NotePlaceContext.Provider value={place}>
              {isLessons(path) || isJournal(path) ? (
                <Notebook content={file.content} />
              ) : (
                <NoteEditContext.Provider value={lines}>
                  <MarkdownView content={file.content} />
                </NoteEditContext.Provider>
              )}
            </NotePlaceContext.Provider>
          </div>
        </div>
      );
    }
    if (notFound) {
      return (
        <div className="empty-note">
          <h1>{t("app.note.notFound.title")}</h1>
          <p>{t("app.note.notFound.text")}</p>
          <Button kind="secondary" onClick={() => navigate("/")}>
            {t("app.note.notFound.back")}
          </Button>
        </div>
      );
    }
    return latest.error ? <ErrorNote error={latest.error} onRetry={latest.reload} /> : <Loading />;
  };

  return (
    <>
      <article className="card note-card" aria-labelledby="note-title">
        <div className="note-toolbar">
          <nav className="crumbs" aria-label={t("app.note.breadcrumb")}>
            {shown && shown.group !== "pinned" && <span>{groupName(shown.group)}</span>}
            {shown && shown.group !== "pinned" && <span aria-hidden>›</span>}
            <span className="crumb-current">{title}</span>
          </nav>
          <div className="note-actions">
            {authors.length > 0 && (
              <span className="authors">
                <BadgeStack people={authors.slice(0, 4)} size={28} />
                <span className="muted">{tn("app.note.authors", authors.length)}</span>
              </span>
            )}
            <Button kind="ghost" onClick={() => setHistoryOpen(true)} disabled={!commits.length}>
              {t("app.note.history")}
            </Button>
            {!editor && file && (archived || (inProjects(path) && !isTemplate(path))) && (
              <Button kind="ghost" busy={archive.busy} onClick={() => leaveFirst(() => void archive.run(latest.data ?? file))}>
                {archived ? t("app.note.restore") : t("app.note.archive")}
              </Button>
            )}
            {!editor && path !== CONTEXT_FILE && path !== proposalsFile && (
              <Button kind="ghost" onClick={() => leaveFirst(() => setMoving(true))} disabled={!file}>
                {t("app.note.move")}
              </Button>
            )}
            {!editor && (
              <Button kind="secondary" busy={opening} onClick={() => leaveFirst(() => void pressEdit())} disabled={!file}>
                {t("app.common.edit")}
              </Button>
            )}
          </div>
        </div>
        {body()}
      </article>
      <NoteAside path={path} file={file} outline={outline} commits={commits} onHistory={() => setHistoryOpen(true)} />
      <HistoryDialog open={historyOpen} onClose={() => setHistoryOpen(false)} commits={commits} title={title} file={latest.data} />
      {file && <MoveDialog open={moving} onClose={() => setMoving(false)} file={file} files={files} />}
      {guard.dialog}
      {leaving}
    </>
  );
}
