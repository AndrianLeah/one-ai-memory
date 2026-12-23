/** The sensitive-data guardrail, from the owner's side: warn, then save only if they insist. */

import { useCallback, useRef, useState } from "react";
import { ApiError } from "../api/index.ts";
import { useT } from "../i18n/index.ts";
import { sensitiveName } from "../sensitive.ts";
import { Dialog } from "./dialog.tsx";
import { Button, withNodes } from "./ui.tsx";

/**
 * Runs a save; if the server says it looks like sensitive data, asks the owner
 * and, only if they confirm, runs it again with the override.
 */
export function useSensitiveGuard() {
  const t = useT();
  const [kind, setKind] = useState<string | null>(null);
  const pending = useRef<{ retry: () => void; cancel: () => void } | null>(null);

  const run = useCallback(<T,>(save: (allowSensitive: boolean) => Promise<T>): Promise<T | null> => {
    return save(false).catch((error: unknown) => {
      if (!(error instanceof ApiError) || !error.sensitive) throw error;
      return new Promise<T | null>((resolve, reject) => {
        pending.current = {
          retry: () => save(true).then(resolve, reject),
          cancel: () => resolve(null),
        };
        setKind(error.sensitive);
      });
    });
  }, []);

  const close = (confirmed: boolean) => {
    const action = pending.current;
    pending.current = null;
    setKind(null);
    if (confirmed) action?.retry();
    else action?.cancel();
  };

  const dialog = (
    <Dialog
      open={kind !== null}
      onClose={() => close(false)}
      title={t("app.sensitive.title")}
      footer={
        <>
          <Button kind="ghost" onClick={() => close(true)}>
            {t("app.sensitive.saveAnyway")}
          </Button>
          <Button kind="primary" onClick={() => close(false)}>
            {t("app.sensitive.backToEditing")}
          </Button>
        </>
      }
    >
      <p>{withNodes(t("app.sensitive.found"), { kind: <strong>{kind && (sensitiveName(kind) ?? kind)}</strong> })}</p>
      <p className="muted">{t("app.sensitive.advice")}</p>
    </Dialog>
  );

  return { run, dialog };
}
