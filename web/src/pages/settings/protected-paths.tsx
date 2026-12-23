/** The files and folders only the owner changes. */

import { Lock, Plus, X } from "lucide-react";
import { useState } from "react";
import { CONTEXT_FILE } from "../../../../src/layouts.ts";
import type { Settings } from "../../api/index.ts";
import { Dialog } from "../../components/dialog.tsx";
import { Button } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { pressed } from "../../keys.ts";
import { sendPath } from "./change.ts";
import { useSave } from "./use-save.ts";

export function ProtectedPaths({ settings }: { settings: Settings }) {
  const t = useT();
  const [removing, setRemoving] = useState<string | null>(null);
  return (
    <section className="card settings-card">
      <h2 className="card-title">{t("app.settings.protected.title")}</h2>
      <p className="muted">{t("app.settings.protected.text")}</p>
      <div className="chips">
        {settings.protectedPaths.map((path) => (
          <span key={path} className="chip mono">
            <Lock size={14} aria-hidden />
            {path}
            <button type="button" className="chip-remove" aria-label={t("app.settings.protected.remove", { path })} onClick={() => setRemoving(path)}>
              <X size={13} />
            </button>
          </span>
        ))}
        <AddPath settings={settings} />
      </div>
      <p className="muted small">{t("app.settings.protected.folderHint")}</p>
      <RemoveProtection settings={settings} path={removing} onClose={() => setRemoving(null)} />
    </section>
  );
}

function AddPath({ settings }: { settings: Settings }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const { run, busy } = useSave(settings);

  if (!open) {
    return (
      <button type="button" className="chip chip-add" onClick={() => setOpen(true)}>
        <Plus size={14} aria-hidden /> {t("app.settings.protected.addPath")}
      </button>
    );
  }

  const add = async () => {
    const field = await sendPath(typed, (path) => run({ addProtected: [path] }, t("app.settings.protected.added", { path })));
    setOpen(field.open);
    setTyped(field.typed);
  };

  return (
    <form
      className="chip-form"
      onSubmit={(event) => {
        event.preventDefault();
        void add();
      }}
    >
      <input
        className="input mono"
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        readOnly={busy}
        placeholder={t("app.settings.protected.placeholder")}
        aria-label={t("app.settings.protected.pathLabel")}
        autoFocus
        onKeyDown={(event) => pressed(event, "Escape") && setOpen(false)}
      />
      <Button kind="primary" type="submit" busy={busy}>
        {t("app.settings.protected.add")}
      </Button>
    </form>
  );
}

/** Removing a protection asks in the app's own dialog, as Revoke and Delete do. */
export function RemoveProtection({ settings, path, onClose }: { settings: Settings; path: string | null; onClose: () => void }) {
  const t = useT();
  const { run, busy } = useSave(settings);
  const remove = async () => {
    if (path && (await run({ removeProtected: [path] }, t("app.settings.protected.removed", { path })))) onClose();
  };
  return (
    <Dialog
      open={path !== null}
      onClose={onClose}
      title={t("app.settings.protected.removeTitle", { path: path ?? "" })}
      footer={
        <>
          <Button kind="ghost" onClick={onClose}>
            {t("app.common.cancel")}
          </Button>
          <Button kind="danger" busy={busy} onClick={() => void remove()}>
            {t("app.settings.protected.removeConfirm")}
          </Button>
        </>
      }
    >
      <p>{path === CONTEXT_FILE ? t("app.settings.protected.removeContext") : t("app.settings.protected.removeOther")}</p>
    </Dialog>
  );
}
