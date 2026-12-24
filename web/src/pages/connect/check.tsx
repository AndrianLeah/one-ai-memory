/** The live check under a guide's steps: waiting, connected, or stopped looking. */

import { Check } from "lucide-react";
import type { ReactNode } from "react";
import type { Check as CheckKind, Client } from "../../clients.ts";
import { Button, Engraving, withNodes } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { hrefOf, onLinkClick } from "../../router.ts";
import { type CheckStatus, useConnectionCheck } from "./use-connection-check.ts";

/** `inSetup`: the setup shows no other page until it is finished, so Assistants is named there, not linked. */
export function ConnectionCheck({ client, kind, tokenId, inSetup }: { client: Client; kind: CheckKind; tokenId: string | null; inSetup: boolean }) {
  const t = useT();
  const [status, again] = useConnectionCheck(client, kind, tokenId);
  return <CheckResult status={status} kind={kind} app={(client.short ?? client.name)(t)} inSetup={inSetup} onAgain={again} />;
}

export function CheckResult({
  status,
  kind,
  app,
  inSetup,
  onAgain,
}: {
  status: CheckStatus;
  kind: CheckKind;
  app: string;
  inSetup: boolean;
  onAgain: () => void;
}) {
  const t = useT();
  let title: ReactNode;
  let text: ReactNode;
  let mark: ReactNode = null;
  if (status.state === "connected") {
    const connections = inSetup ? (
      t("connect.check.connections")
    ) : (
      <a href={hrefOf({ page: "connections" })} onClick={onLinkClick}>
        {t("connect.check.connections")}
      </a>
    );
    title = kind === "new" ? t("connect.check.connected", { name: status.connection.label }) : t("connect.check.called", { name: status.connection.label });
    text = withNodes(t("connect.check.connectedText"), { connections });
    mark = <Check size={16} aria-hidden className="client-check-tick" />;
  } else if (status.state === "stopped") {
    title = t("connect.check.stopped");
    text = t("connect.check.stoppedText");
  } else {
    title = kind === "new" ? t("connect.check.waiting") : t("connect.check.waitingCall");
    text = kind === "new" ? t("connect.check.waitingText", { app }) : t("connect.check.waitingCallText", { app });
    mark = (
      <span className="client-check-dots" aria-hidden>
        <span />
        <span />
        <span />
      </span>
    );
  }

  return (
    <div className="client-check">
      <Engraving of="squirrel" />
      <div className="client-check-text" role="status">
        <p className="client-check-title">
          {mark}
          {title}
        </p>
        <p>{text}</p>
      </div>
      {status.state === "stopped" && (
        <Button kind="secondary" onClick={onAgain}>
          {t("connect.check.again")}
        </Button>
      )}
    </div>
  );
}
