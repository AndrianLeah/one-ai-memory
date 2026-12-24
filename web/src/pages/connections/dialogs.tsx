/** What the page of a connection asks: a new name, a new token, or its end. */

import { type FormEvent, useId, useState } from "react";
import { type Connection, request, useMutation } from "../../api/index.ts";
import { TOKEN_VARIABLE } from "../../clients.ts";
import { Dialog } from "../../components/dialog.tsx";
import { Snippet } from "../../components/snippet.tsx";
import { Button, withNodes } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { toast } from "../../toast.ts";

interface Props {
  open: boolean;
  onClose: () => void;
  connection: Connection;
}

export function RenameDialog({ open, onClose, connection }: Props) {
  const t = useT();
  // What was typed; until then, and at every opening, the name it has.
  const [typed, setTyped] = useState<string | null>(null);
  const name = typed ?? connection.label;
  const label = name.trim();
  const nameId = useId();
  const hintId = useId();
  const close = () => {
    setTyped(null);
    onClose();
  };
  const { run, busy } = useMutation(() => request("POST /api/connections/rename", { body: { id: connection.id, label } }), {
    changes: ["GET /api/connections"],
    done: () => {
      toast(t("app.connections.renamed", { name: label }));
      close();
    },
  });
  const save = (event?: FormEvent) => {
    event?.preventDefault();
    if (!label || label === connection.label) close();
    else void run();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title={t("app.connections.renameTitle")}
      footer={
        <>
          <Button kind="ghost" onClick={close}>
            {t("app.common.cancel")}
          </Button>
          <Button kind="primary" busy={busy} disabled={!label} onClick={() => save()}>
            {t("app.connections.renameSave")}
          </Button>
        </>
      }
    >
      <form className="rename-form" onSubmit={save}>
        <label className="rename-label" htmlFor={nameId}>
          {t("app.connections.renameLabel")}
        </label>
        <input
          id={nameId}
          className="input"
          value={name}
          maxLength={40}
          onChange={(e) => setTyped(e.target.value)}
          onFocus={(e) => e.target.select()}
          aria-describedby={hintId}
          autoFocus
        />
        <p id={hintId} className="muted small">
          {t("app.connections.renameHint")}
        </p>
      </form>
    </Dialog>
  );
}

/** `onRevoked`: where to go when its page is gone with it. */
export function RevokeDialog({ open, onClose, connection, onRevoked }: Props & { onRevoked?: () => void }) {
  const t = useT();
  const { run, busy } = useMutation(() => request("POST /api/connections/revoke", { body: { id: connection.id } }), {
    changes: ["GET /api/connections"],
    done: () => {
      toast(t("app.connections.revoked", { name: connection.label }));
      onRevoked?.();
    },
  });
  const revoke = async () => {
    await run();
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("app.connections.revokeTitle", { name: connection.label })}
      footer={
        <>
          <Button kind="ghost" onClick={onClose}>
            {t("app.common.cancel")}
          </Button>
          <Button kind="danger" busy={busy} onClick={() => void revoke()}>
            {t("app.connections.revoke")}
          </Button>
        </>
      }
    >
      <p>{t(connection.kind === "token" ? "app.connections.revokeTokenText" : "app.connections.revokeText")}</p>
    </Dialog>
  );
}

/** A new token for a token connection whose agent lost its own: confirm, then show it once. */
export function RegenerateDialog({ open, onClose, connection }: Props) {
  const t = useT();
  const [token, setToken] = useState<string | null>(null);
  const { run, busy } = useMutation(() => request("POST /api/connections/regenerate", { body: { id: connection.id } }), {
    done: (answer) => setToken(answer.token),
  });
  const close = () => {
    setToken(null);
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      busy={busy}
      title={t(token ? "app.connections.newTokenTitle" : "app.connections.regenerateTitle", { name: connection.label })}
      footer={
        token ? (
          <Button onClick={close}>{t("app.connections.regenerateDone")}</Button>
        ) : (
          <>
            <Button kind="ghost" disabled={busy} onClick={close}>
              {t("app.common.cancel")}
            </Button>
            <Button kind="primary" busy={busy} onClick={() => void run()}>
              {t("app.connections.regenerate")}
            </Button>
          </>
        )
      }
    >
      {token ? (
        <>
          <p>{withNodes(t("app.connections.newTokenText"), { variable: <code>{TOKEN_VARIABLE}</code> })}</p>
          <Snippet value={token} primary />
        </>
      ) : (
        <p>{t("app.connections.regenerateText")}</p>
      )}
    </Dialog>
  );
}
