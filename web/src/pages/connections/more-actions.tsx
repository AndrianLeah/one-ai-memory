/** Rename, Regenerate (tokens only) and Revoke behind "…", in the account menu's style: a disclosure, not an ARIA menu. */

import { Ellipsis } from "lucide-react";
import { useCallback, useId, useRef, useState } from "react";
import type { Connection } from "../../api/index.ts";
import { useDismiss } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { RegenerateDialog, RenameDialog, RevokeDialog } from "./dialogs.tsx";

/** `labelId` is the connection's name on the page: every card has this same button. */
export function MoreActions({ connection, labelId }: { connection: Connection; labelId: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState<"rename" | "regenerate" | "revoke" | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  useDismiss(open, useCallback(() => setOpen(false), []), root, button);
  // The picked item goes away with the menu: focus "…" first, so the dialog it opens gives the focus back there.
  const pick = (dialog: typeof asking) => () => {
    button.current?.focus();
    setOpen(false);
    setAsking(dialog);
  };
  const done = () => setAsking(null);

  return (
    <>
      <div className="connection-more" ref={root}>
        <button
          ref={button}
          type="button"
          className="connection-more-btn"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          aria-label={t("app.connections.more")}
          aria-describedby={labelId}
          title={t("app.connections.more")}
          onClick={() => setOpen(!open)}
        >
          <Ellipsis size={16} aria-hidden />
        </button>
        {open && (
          <div className="menu" id={panelId}>
            <button type="button" onClick={pick("rename")}>
              {t("app.connections.rename")}
            </button>
            {connection.kind === "token" && (
              <button type="button" onClick={pick("regenerate")}>
                {t("app.connections.regenerateToken")}
              </button>
            )}
            <button type="button" className="menu-danger" onClick={pick("revoke")}>
              {t("app.connections.revoke")}
            </button>
          </div>
        )}
      </div>
      <RenameDialog open={asking === "rename"} onClose={done} connection={connection} />
      <RevokeDialog open={asking === "revoke"} onClose={done} connection={connection} />
      {connection.kind === "token" && <RegenerateDialog open={asking === "regenerate"} onClose={done} connection={connection} />}
    </>
  );
}
