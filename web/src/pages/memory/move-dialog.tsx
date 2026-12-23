/** Renames a note or moves it to another folder: a new path, the same content and history on GitHub. */

import { useEffect, useState } from "react";
import { type MemoryEntry, type MemoryFile, request, useMutation } from "../../api/index.ts";
import { Dialog } from "../../components/dialog.tsx";
import { Button, withNodes } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { fileName, folderOf, foldersOf } from "../../memory/new-note.ts";
import { navigate, noteHref } from "../../router.ts";
import { toast } from "../../toast.ts";

export function MoveDialog({ open, onClose, file, files }: { open: boolean; onClose: () => void; file: MemoryFile; files: MemoryEntry[] }) {
  const t = useT();
  const [name, setName] = useState("");
  const [folder, setFolder] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setName(file.path.split("/").pop()!.replace(/\.md$/i, ""));
    setFolder(folderOf(file.path));
    setError(null);
  }, [open, file.path]);

  const to = `${folder}${fileName(name)}.md`;
  const exists = to !== file.path && files.some((one) => one.path === to);
  const valid = fileName(name).length > 0 && !exists;

  const move = useMutation(() => request("POST /api/move", { body: { from: file.path, to, version: file.version } }), {
    changes: "memory",
    done() {
      toast(t("app.move.done", { path: to }), "success");
      onClose();
      navigate(noteHref(to));
    },
    failed: (failure) => setError(failure.message),
  });
  const send = () => {
    if (!valid) return;
    if (to === file.path) return onClose();
    setError(null);
    void move.run();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("app.move.title")}
      footer={
        <>
          <Button kind="ghost" onClick={onClose}>
            {t("app.common.cancel")}
          </Button>
          <Button kind="primary" busy={move.busy} disabled={!valid} onClick={send}>
            {t("app.move.confirm")}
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
        <label className="field">
          <span>{t("app.move.name")}</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </label>
        <label className="field">
          <span>{t("app.move.folder")}</span>
          <select className="input" value={folder} onChange={(e) => setFolder(e.target.value)}>
            {foldersOf(files).map((one) => (
              <option key={one} value={one}>
                {one || t("app.move.top")}
              </option>
            ))}
          </select>
        </label>
        <p className="muted small">{exists ? t("app.move.exists") : withNodes(t("app.move.willBe"), { path: <span className="mono">{to}</span> })}</p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}
