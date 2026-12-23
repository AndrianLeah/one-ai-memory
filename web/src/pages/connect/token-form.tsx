/** A token for a cloud agent (src/tokens.ts): its name filled in, then the token, shown in the step that uses it. */

import { type FormEvent, useState } from "react";
import { request, useMutation } from "../../api/index.ts";
import { Button } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";

/** The token a guide created: its connection (for the check), its name and its value, shown once. */
export interface CreatedToken {
  id: string;
  name: string;
  value: string;
}

export function TokenForm({ name: initial, token, onCreated }: { name: string; token: CreatedToken | null; onCreated: (token: CreatedToken) => void }) {
  const t = useT();
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const label = name.trim();
  const { run, busy } = useMutation(() => request("POST /api/connections/tokens", { body: { label } }), {
    changes: ["GET /api/connections"],
    done: (created) => onCreated({ id: created.id, name: created.label, value: created.token }),
    failed: (e) => setError(e.message),
  });

  if (token) {
    return (
      <p className="client-status client-status-success">
        <span className="client-status-dot" aria-hidden />
        {t("connect.token.created", { name: token.name })}
      </p>
    );
  }

  const create = (event: FormEvent) => {
    event.preventDefault();
    if (!label || busy) return;
    setError(null);
    void run();
  };

  return (
    <form className="client-token" onSubmit={create}>
      <div className="client-token-row">
        <input className="input" aria-label={t("connect.token.nameLabel")} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        <Button kind="primary" type="submit" busy={busy} disabled={!label}>
          {t("connect.token.create")}
        </Button>
      </div>
      {error && (
        <p className="client-status client-status-danger" role="alert">
          <span className="client-status-dot" aria-hidden />
          {t("connect.token.failed", { error })}
        </p>
      )}
    </form>
  );
}
