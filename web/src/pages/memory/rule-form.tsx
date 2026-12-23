/** One rule of a note, changed or added in its place on the page: its text, when it applies and why. */

import { type RefObject, useRef, useState, useSyncExternalStore } from "react";
import type { Lang } from "../../../../src/layouts.ts";
import { ApiError, changeCached, request, useMutation } from "../../api/index.ts";
import type { useSensitiveGuard } from "../../components/sensitive.tsx";
import { Button } from "../../components/ui.tsx";
import { type MessageKey, useT } from "../../i18n/index.ts";
import { pressed } from "../../keys.ts";
import { noteQueue } from "../../memory/queue.ts";
import type { RuleDraft } from "../../memory/rule.ts";
import { NoteChanged, saveRule } from "../../memory/saving.ts";
import type { RuleForm as OpenRule, Writing } from "../../memory/writing.ts";
import { toast } from "../../toast.ts";
import { noteNow } from "./note-now.ts";
import { type Caret, useCaret } from "./use-caret.ts";

interface Props {
  writing: Writing;
  form: OpenRule;
  caret: RefObject<Caret | null>;
  /** Takes back the message that says why the form isn't saved. The note's page has it, as this form is drawn anew where it goes on. */
  refusal: RefObject<(() => void) | null>;
  /** The memory's language. */
  lang: Lang;
  /** The guard's, whose dialog the note's page has. */
  run: ReturnType<typeof useSensitiveGuard>["run"];
}

/** Drawn with the key `form.id`: another opening is another form. */
export function RuleForm(props: Props) {
  const { writing } = props;
  const written = useSyncExternalStore(writing.subscribe, writing.rule, writing.rule);
  return written && <Fields {...props} written={written} />;
}

function Fields({ writing, form, caret, refusal, lang, run, written }: Props & { written: RuleDraft }) {
  const t = useT();
  const { id, restored } = form;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const element = useRef<HTMLFormElement>(null);
  useCaret(element, id, caret);
  // Cancel and Esc are the owner's own choice; a link or Back while writing asks first.
  const close = () => writing.close(id);

  const { run: ask, busy } = useMutation(
    (op: "save" | "remove", _done: MessageKey) =>
      run((allowSensitive) =>
        saveRule(op, form, written, {
          read: () => noteNow(form.file.path),
          post: (change) =>
            noteQueue.ask({
              kind: "rule",
              path: change.path,
              version: change.version,
              send: (version) => request("POST /api/line", { body: { ...change, version, allowSensitive } }),
            }),
        }).catch((error: unknown) => {
          // The owner gave this text up meanwhile: there is nothing left to ask about it.
          if (error instanceof ApiError && error.sensitive && writing.form()?.id !== id) return null;
          throw error;
        }),
      ),
    {
      changes: "memory",
      done({ content, version }, _op, message) {
        changeCached("GET /api/file", { path: form.file.path }, (note) => ({ ...note, content, version }));
        toast(t(message), "success");
        close();
      },
      failed(error) {
        const kept = error instanceof NoteChanged && error.now !== null && writing.ruleGone(id, error.now, lang);
        const takeBack = toast(kept ? t("app.rule.changed") : error.message, "danger");
        if (writing.form()?.id === id) refusal.current = takeBack;
      },
    },
  );
  const send = async (...asked: Parameters<typeof ask>) => {
    if (!writing.sendRule(id)) return;
    refusal.current?.();
    if (!(await ask(...asked))) writing.notSaved(id);
  };
  const save = () => {
    if (written.rule.trim().length >= 3) void send("save", "app.rule.saved");
  };

  return (
    <form
      ref={element}
      className="rule-form"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      onKeyDown={(e) => {
        if (pressed(e, "Escape") && !busy) close();
        if ((e.ctrlKey || e.metaKey) && pressed(e, "Enter")) save();
      }}
    >
      {restored && (
        <p className="muted small" role="status">
          {t("app.leave.restored")}
        </p>
      )}
      {/* What is sent is what stays: nothing can be typed while it is on its way. */}
      <textarea className="input" rows={2} value={written.rule} onChange={(e) => writing.write(id, { rule: e.target.value })} aria-label={t("app.rule.text")} readOnly={busy} />
      <div className="rule-form-scope">
        <label className="field">
          <span>{t("app.rule.when")}</span>
          <input className="input" value={written.when} onChange={(e) => writing.write(id, { when: e.target.value })} placeholder={t("app.rule.optional")} readOnly={busy} />
        </label>
        <label className="field">
          <span>{t("app.rule.why")}</span>
          <input className="input" value={written.why} onChange={(e) => writing.write(id, { why: e.target.value })} placeholder={t("app.rule.optional")} readOnly={busy} />
        </label>
      </div>
      <div className="rule-form-actions">
        {written.was !== null && (
          <Button kind="ghost" className="btn-danger-text" disabled={busy} onClick={() => (confirmDelete ? void send("remove", "app.rule.deleted") : setConfirmDelete(true))}>
            {confirmDelete ? t("app.rule.deleteConfirm") : t("app.rule.delete")}
          </Button>
        )}
        <span className="spacer" />
        <Button kind="ghost" disabled={busy} onClick={close}>
          {t("app.common.cancel")}
        </Button>
        <Button kind="primary" type="submit" busy={busy} disabled={written.rule.trim().length < 3}>
          {t("app.editor.save")}
        </Button>
      </div>
    </form>
  );
}
