/** The sensitive-data guardrail, from the owner's side: warn, then save only if they insist. */

import { useCallback, useRef, useState } from "react";
import { ApiError } from "../api.ts";
import { Button, Dialog } from "./ui.tsx";

const KINDS: Record<string, string> = {
  "a private key": "una chiave privata",
  "a GitHub token": "un token GitHub",
  "an OpenAI/Anthropic-style API key": "una chiave API",
  "an AWS access key": "una chiave di accesso AWS",
  "a Google API key": "una chiave API di Google",
  "a Slack token": "un token Slack",
  "a Stripe live key": "una chiave Stripe",
  "a JSON Web Token": "un token JWT",
  "a password": "una password",
  "a payment card number": "un numero di carta di pagamento",
  "an IBAN": "un IBAN",
  "an Italian tax code (codice fiscale)": "un codice fiscale",
};

export const sensitiveName = (kind: string) => KINDS[kind] ?? kind;

/**
 * Runs a save; if the server says it looks like sensitive data, asks the owner
 * and, only if they confirm, runs it again with the override.
 */
export function useSensitiveGuard() {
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
      title="Sembrano dati sensibili"
      footer={
        <>
          <Button kind="ghost" onClick={() => close(true)}>
            Salva comunque
          </Button>
          <Button kind="primary" onClick={() => close(false)}>
            Torna a modificare
          </Button>
        </>
      }
    >
      <p>
        Il testo sembra contenere <strong>{kind ? sensitiveName(kind) : ""}</strong>. Ogni assistente collegato può leggere la memoria,
        e se il repository venisse violato lo leggerebbe chiunque.
      </p>
      <p className="muted">
        Meglio scrivere solo dove si trova, per esempio «nel password manager». Se salvi comunque, l'eccezione resta registrata nella
        cronologia.
      </p>
    </Dialog>
  );

  return { run, dialog };
}
