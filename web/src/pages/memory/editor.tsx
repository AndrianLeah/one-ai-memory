/** The whole note as text. What each event makes of what is being written is in web/src/memory/writing.ts. */

import { Lock, Trash2 } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { changeCached, request, useMutation } from "../../api/index.ts";
import { Dialog } from "../../components/dialog.tsx";
import { useSensitiveGuard } from "../../components/sensitive.tsx";
import { Button, IconButton, withNodes } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { type Editing, textInBox } from "../../memory/editing.ts";
import { noteQueue } from "../../memory/queue.ts";
import { deleteNote, NoteChanged, saveNote } from "../../memory/saving.ts";
import type { EditorForm, Writing } from "../../memory/writing.ts";
import { leaveFirst, navigate } from "../../router.ts";
import { toast } from "../../toast.ts";
import { noteNow } from "./note-now.ts";

/** Drawn with the key `form.id`: another opening is another editor. */
export function Editor({ writing, form: { id, restored } }: { writing: Writing; form: EditorForm }) {
  const editing = useSyncExternalStore(writing.subscribe, writing.editing, writing.editing);
  return editing && <Text writing={writing} id={id} restored={restored} editing={editing} />;
}

function Text({ writing, id, restored, editing }: { writing: Writing; id: number; restored: boolean; editing: Editing }) {
  const t = useT();
  const { base, reason } = editing;
  const { path } = base;
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const guard = useSensitiveGuard();
  const read = () => noteNow(path);

  /** Says why the text is not saved. After a conflict, that saving again puts it over what is there now. */
  const refused = (failure: Error) => {
    const { now } = failure instanceof NoteChanged ? failure : {};
    writing.notSaved(id, now);
    setError(now === undefined || !writing.unsaved() ? failure.message : t(now ? "app.editor.changed" : "app.editor.gone"));
  };
  const save = useMutation(
    (sent: Editing) =>
      guard.run((allowSensitive) =>
        saveNote(sent, {
          read,
          put: (version) =>
            noteQueue.ask({
              kind: "text",
              path,
              version,
              send: () => request("PUT /api/file", { body: { path, content: sent.text, version, reason: sent.reason.trim(), allowSensitive } }),
            }),
        }),
      ),
    {
      changes: "memory",
      done({ version }, sent) {
        changeCached("GET /api/file", { path }, (note) => ({ ...note, content: sent.text, version }));
        const left = writing.saved(id, sent.text, version);
        if (left === "all") toast(t("app.editor.saved"), "success");
        else if (left === "again") void send();
      },
      failed: refused,
    },
  );
  const send = async () => {
    const sent = writing.save(id);
    if (!sent) return;
    setError(null);
    if (!(await save.run(sent))) writing.notSaved(id); // refused above, or taken back by the owner
  };

  const remove = useMutation(() => deleteNote(editing, { read, remove: (version) => request("DELETE /api/file", { query: { path, version } }) }), {
    changes: "memory",
    done() {
      toast(t("app.editor.deleted"));
      if (writing.close(id)) navigate("/");
    },
    failed(failure) {
      refused(failure);
      setDeleting(false);
    },
  });

  return (
    <form
      className="editor"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
          e.preventDefault();
          void send();
        }
      }}
    >
      {base.protected && (
        <p className="editor-note">
          <Lock size={15} aria-hidden /> {t("app.editor.protected")}
        </p>
      )}
      {restored && (
        <p className="editor-note" role="status">
          {t("app.leave.restored")}
        </p>
      )}
      <textarea
        className="editor-text"
        value={textInBox(editing)}
        onChange={(e) => writing.write(id, { text: e.target.value })}
        spellCheck
        aria-label={t("app.editor.contentLabel", { path })}
        autoFocus
      />
      <div className="editor-bar">
        <input
          className="input"
          value={reason}
          onChange={(e) => writing.write(id, { reason: e.target.value })}
          placeholder={t("app.editor.reasonPlaceholder")}
          aria-label={t("app.editor.reasonLabel")}
          maxLength={100}
        />
        <div className="editor-buttons">
          <IconButton label={t("app.editor.delete")} className="danger" onClick={() => setDeleting(true)}>
            <Trash2 size={17} />
          </IconButton>
          <Button kind="ghost" onClick={() => leaveFirst(() => writing.close(id))}>
            {t("app.common.cancel")}
          </Button>
          <Button kind="primary" type="submit" busy={save.busy}>
            {t("app.editor.save")}
          </Button>
        </div>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {guard.dialog}
      <Dialog
        open={deleting}
        onClose={() => setDeleting(false)}
        busy={remove.busy}
        title={t("app.editor.deleteTitle")}
        footer={
          <>
            <Button kind="ghost" disabled={remove.busy} onClick={() => setDeleting(false)}>
              {t("app.common.cancel")}
            </Button>
            {/* During a save the note has no version to delete yet. */}
            <Button kind="danger" busy={remove.busy || save.busy} onClick={() => void remove.run()}>
              {t("app.editor.deleteConfirm")}
            </Button>
          </>
        }
      >
        <p>{withNodes(t("app.editor.deleteText"), { path: <span className="mono">{path}</span> })}</p>
      </Dialog>
    </form>
  );
}
