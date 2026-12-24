/** What a connection may do and which notes it sees; a link shows what it receives at the start of a chat. */

import { ArrowRight } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { type Connection, request, useApi, useMutation } from "../../api/index.ts";
import { Button, Segmented } from "../../components/ui.tsx";
import { type MessageKey, useT } from "../../i18n/index.ts";
import { toast } from "../../toast.ts";
import { type Access, accessOf, sameAccess, savedAs } from "./access.ts";
import { folderChoices, OUTSIDE } from "./folders.ts";
import { PreviewDialog } from "./preview-dialog.tsx";

const MODES: ReadonlyArray<{ mode: Connection["mode"]; title: MessageKey; text: MessageKey }> = [
  { mode: "write", title: "app.access.write", text: "app.access.writeText" },
  { mode: "propose", title: "app.access.propose", text: "app.access.proposeText" },
  { mode: "read", title: "app.access.read", text: "app.access.readText" },
];

/** Two columns; `children` go under the second. Save and Cancel come up once something changed. */
export function AccessForm({ connection, children }: { connection: Connection; children?: ReactNode }) {
  const t = useT();
  const index = useApi("GET /api/memory");
  // What the owner has changed, kept until it is saved, whatever the page learns meanwhile.
  const [chosen, setChosen] = useState<Access | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const access = chosen ?? accessOf(connection);
  const { mode, some, folders } = access;
  const change = (part: Partial<Access>) => setChosen({ ...access, ...part });
  const changed = !sameAccess(access, accessOf(connection));
  const name = useId();
  const whatId = useId();
  const whichId = useId();
  const scopeNoteId = useId();
  // "Only some folders" with none ticked would hide every note but the two always visible: ask for one instead.
  const noneChosen = some && folders.length === 0;

  const { run: save, busy } = useMutation(() => request("POST /api/connections/access", { body: { id: connection.id, ...savedAs(access) } }), {
    changes: ["GET /api/connections"],
    // The choices stay on screen until the list, read again, has them too.
    done: () => toast(t("app.access.saved", { name: connection.label }), "success"),
  });

  return (
    <div className="access">
      <section className="access-part" aria-labelledby={whatId}>
        <h2 id={whatId}>{t("app.access.what")}</h2>
        <div className="choices" role="radiogroup" aria-labelledby={whatId}>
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
                  <span>{locked ? t("app.access.connectAgain") : t(option.text)}</span>
                </span>
              </label>
            );
          })}
        </div>
      </section>
      <div className="access-side">
        <section className="access-part" aria-labelledby={whichId}>
          <h2 id={whichId}>{t("app.access.which")}</h2>
          <Segmented<"all" | "some">
            label={t("app.access.which")}
            labelledBy={whichId}
            value={some ? "some" : "all"}
            onChange={(scope) => change({ some: scope === "some" })}
            options={[
              { value: "all", label: t("app.access.all") },
              { value: "some", label: t("app.access.some") },
            ]}
          />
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
          {some && (
            <p id={scopeNoteId} className="access-note" aria-live="polite">
              {noneChosen ? t("app.access.pickOne") : t("app.access.always")}
            </p>
          )}
          <button type="button" className="link-button" onClick={() => setPreviewing(true)}>
            {t("app.access.preview")} <ArrowRight size={15} aria-hidden />
          </button>
        </section>
        {children}
      </div>
      {changed && (
        <div className="access-save">
          <Button kind="ghost" disabled={busy} onClick={() => setChosen(null)}>
            {t("app.common.cancel")}
          </Button>
          <Button kind="primary" busy={busy} disabled={noneChosen} aria-describedby={noneChosen ? scopeNoteId : undefined} onClick={() => void save()}>
            {t("app.connections.renameSave")}
          </Button>
        </div>
      )}
      <PreviewDialog open={previewing} onClose={() => setPreviewing(false)} connection={connection} access={savedAs(access)} />
    </div>
  );
}
