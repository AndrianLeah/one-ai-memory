/** The exact text a connection would receive from memory_context with the access being chosen, and its size. */

import { type AccessMode, type Connection, useApi } from "../../api/index.ts";
import { Dialog } from "../../components/dialog.tsx";
import { Button, ErrorNote, Loading } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { aboutTokens, kilobytes } from "../../size.ts";

export function PreviewDialog({
  open,
  onClose,
  connection,
  access,
}: {
  open: boolean;
  onClose: () => void;
  connection: Connection;
  access: { mode: AccessMode; folders: string[] | null };
}) {
  const t = useT();
  const preview = useApi(open ? "GET /api/connections/preview" : null, { id: connection.id, mode: access.mode, folders: JSON.stringify(access.folders) });
  return (
    <Dialog
      open={open}
      onClose={onClose}
      wide
      title={t("app.access.previewTitle", { name: connection.label })}
      footer={
        <Button kind="primary" onClick={onClose}>
          {t("app.access.back")}
        </Button>
      }
    >
      {preview.error && <ErrorNote error={preview.error} onRetry={preview.reload} />}
      {!preview.data && !preview.error && <Loading />}
      {preview.data && (
        <div className="access-preview">
          <p className="muted small">{t("app.access.previewText", { tokens: aboutTokens(preview.data.bytes), size: kilobytes(preview.data.bytes) })}</p>
          <pre className="access-preview-text">{preview.data.text}</pre>
        </div>
      )}
    </Dialog>
  );
}
