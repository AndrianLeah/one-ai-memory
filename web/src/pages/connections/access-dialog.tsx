/** What a connection may do and which notes it sees; a link shows what it receives at the start of a chat. */

import { ArrowRight } from "lucide-react";
import { useId, useState } from "react";
import { type Connection, request, useApi, useMutation } from "../../api/index.ts";
import { Dialog } from "../../components/dialog.tsx";
import { Button } from "../../components/ui.tsx";
import { type MessageKey, useT } from "../../i18n/index.ts";
import { toast } from "../../toast.ts";
import { folderChoices, OUTSIDE } from "./folders.ts";
import { PreviewDialog } from "./preview-dialog.tsx";

/** The form: `folders` keeps its ticks while "All" is chosen. */
interface Access {
  mode: Connection["mode"];
  some: boolean;
  folders: string[];
}

const accessOf = ({ mode, folders }: Connection): Access => ({ mode, some: folders !== null, folders: folders ?? [] });

const MODES: ReadonlyArray<{ mode: Connection["mode"]; title: MessageKey; text: MessageKey }> = [
  { mode: "write", title: "app.access.write", text: "app.access.writeText" },
  { mode: "propose", title: "app.access.propose", text: "app.access.proposeText" },
  { mode: "read", title: "app.access.read", text: "app.access.readText" },
];

export function AccessDialog({ open, onClose, connection }: { open: boolean; onClose: () => void; connection: Connection }) {
  const t = useT();
  const index = useApi(open ? "GET /api/memory" : null);
  // What the owner has changed, kept until the dialog closes, whatever the page learns meanwhile.
  const [chosen, setChosen] = useState<Access | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const { mode, some, folders } = chosen ?? accessOf(connection);
  const change = (part: Partial<Access>) => setChosen({ mode, some, folders, ...part });
  const access = { mode, folders: some ? folders : null };
  const name = useId();
  const scopeNoteId = useId();
  // "Only these folders" with none ticked would hide every note but the two always visible: ask for one instead.
  const noneChosen = some && folders.length === 0;

  const close = () => {
    setChosen(null);
    setPreviewing(false);
    onClose();
  };
  const { run: save, busy } = useMutation(() => request("POST /api/connections/access", { body: { id: connection.id, ...access } }), {
    changes: ["GET /api/connections"],
    done: () => {
      toast(t("app.access.saved", { name: connection.label }), "success");
      close();
    },
  });

  return (
    <>
      <Dialog
        open={open}
        onClose={close}
        title={t("app.access.title", { name: connection.label })}
        footer={
          <>
            <Button kind="ghost" onClick={close}>
              {t("app.common.cancel")}
            </Button>
            <Button kind="primary" busy={busy} disabled={noneChosen} aria-describedby={noneChosen ? scopeNoteId : undefined} onClick={() => void save()}>
              {t("app.connections.renameSave")}
            </Button>
          </>
        }
      >
        <div className="access-form">
          <fieldset className="access-group">
            <legend>{t("app.access.what")}</legend>
            {MODES.map((option) => {
              const locked = option.mode !== "read" && !connection.canWrite;
              return (
                <label key={option.mode} className={`choice${mode === option.mode ? " selected" : ""}${locked ? " disabled" : ""}`}>
                  <input
                    type="radio"
                    name={`${name}-mode`}
                    value={option.mode}
                    checked={mode === option.mode}
                    disabled={locked}
                    onChange={() => change({ mode: option.mode })}
                  />
                  <span>
                    <strong>{t(option.title)}</strong>
                    <span className="muted small">{locked ? t("app.access.connectAgain") : t(option.text)}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>
          <fieldset className="access-group">
            <legend>{t("app.access.which")}</legend>
            <span className="access-scope">
              <label>
                <input type="radio" name={`${name}-scope`} checked={!some} onChange={() => change({ some: false })} /> {t("app.access.all")}
              </label>
              <label>
                <input type="radio" name={`${name}-scope`} checked={some} onChange={() => change({ some: true })} /> {t("app.access.some")}
              </label>
            </span>
            {some && (
              <ul className="folder-list">
                {folderChoices(index.data?.files.map((file) => file.path), [...(connection.folders ?? []), ...folders]).map(({ folder, gone }) => (
                  <li key={folder || "outside"}>
                    <label>
                      <input
                        type="checkbox"
                        checked={folders.includes(folder)}
                        onChange={(event) => change({ folders: event.target.checked ? [...folders, folder] : folders.filter((f) => f !== folder) })}
                      />
                      {folder === OUTSIDE ? <span>{t("app.access.outside")}</span> : <span className="mono">{folder}</span>}
                      {gone && <span className="muted small"> {t("app.access.gone")}</span>}
                    </label>
                  </li>
                ))}
              </ul>
            )}
            <p id={scopeNoteId} className="muted small" aria-live="polite">
              {noneChosen ? t("app.access.pickOne") : t("app.access.always")}
            </p>
          </fieldset>
          <button type="button" className="link-button" onClick={() => setPreviewing(true)}>
            {t("app.access.preview")} <ArrowRight size={15} aria-hidden />
          </button>
        </div>
      </Dialog>
      <PreviewDialog open={open && previewing} onClose={() => setPreviewing(false)} connection={connection} access={access} />
    </>
  );
}
