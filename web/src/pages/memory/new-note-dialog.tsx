/** Makes a note from the library: a project from the memory's own template, this month's journal, or an empty one. */

import { useEffect, useState } from "react";
import { LAYOUTS } from "../../../../src/layouts.ts";
import { type MemoryEntry, request, useMutation } from "../../api/index.ts";
import { Dialog } from "../../components/dialog.tsx";
import { Button, Segmented, withNodes } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { newNotePath, type Place, startingText } from "../../memory/new-note.ts";
import { navigate, noteHref } from "../../router.ts";
import { localMonth } from "../../time.ts";
import { useMemoryLang } from "./memory-lang.ts";

export function NewNoteDialog({
  open,
  onClose,
  files,
  proposalsFile,
  onMade,
}: {
  open: boolean;
  onClose: () => void;
  files: MemoryEntry[];
  proposalsFile: string;
  /** The note is there, and about to open. */
  onMade: (path: string) => void;
}) {
  const t = useT();
  const [place, setPlace] = useState<Place>("project");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setName("");
    setError(null);
  }, [open]);

  const month = localMonth();
  const lang = useMemoryLang(proposalsFile);
  const layout = LAYOUTS[lang];
  const path = newNotePath(place, name, month, layout);
  const exists = files.some((file) => file.path === path);

  const create = useMutation(
    async () => {
      const hasTemplate = place === "project" && files.some((file) => file.path === layout.projectTemplate);
      const template = hasTemplate ? (await request("GET /api/file", { query: { path: layout.projectTemplate } })).content : undefined;
      return request("PUT /api/file", { body: { path, content: startingText({ place, name, month, lang, template }), reason: t("app.newNote.reason", { path }) } });
    },
    {
      changes: "memory",
      done() {
        onMade(path);
        onClose();
        navigate(noteHref(path));
      },
      failed: (failure) => setError(failure.message),
    },
  );
  const send = () => {
    if (!path || exists) return;
    setError(null);
    void create.run();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("app.newNote.title")}
      footer={
        <>
          <Button kind="ghost" onClick={onClose}>
            {t("app.common.cancel")}
          </Button>
          <Button kind="primary" busy={create.busy} disabled={!path || exists} onClick={send}>
            {t("app.newNote.create")}
          </Button>
        </>
      }
    >
      <form
        className="form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <Segmented<Place>
          label={t("app.newNote.kind")}
          value={place}
          onChange={setPlace}
          options={[
            { value: "project", label: t("app.newNote.project") },
            { value: "journal", label: t("app.newNote.journal") },
            { value: "root", label: t("app.newNote.other") },
          ]}
        />
        {place !== "journal" && (
          <label className="field">
            <span>{t("app.newNote.name")}</span>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={place === "project" ? t("app.newNote.projectPlaceholder") : t("app.newNote.otherPlaceholder")}
              autoFocus
            />
          </label>
        )}
        {path && (
          <p className="muted small">
            {withNodes(t("app.newNote.willBe"), { path: <span className="mono">{path}</span> })}
            {exists && ` · ${t("app.newNote.exists")}`}
          </p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}
