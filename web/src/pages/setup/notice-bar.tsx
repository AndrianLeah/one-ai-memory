/** The message at the top of the card about a way back from GitHub that didn't work. */

import { X } from "lucide-react";
import { IconButton } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import type { SimpleNotice } from "./notice.ts";

export function NoticeBar({ notice, login, onDismiss }: { notice: SimpleNotice; login: string | null; onDismiss: () => void }) {
  const t = useT();
  const text: Record<SimpleNotice, string> = {
    expired: t("setup.notice.expired"),
    failed: t("setup.notice.failed"),
    denied: login ? t("setup.notice.denied", { login }) : t("setup.notice.deniedAny"),
    signinExpired: t("setup.notice.signinExpired"),
    cancelled: t("setup.notice.cancelled"),
  };
  return (
    <div className="setup-notice" role="alert">
      <p>{text[notice]}</p>
      <IconButton label={t("setup.notice.dismiss")} onClick={onDismiss}>
        <X size={16} />
      </IconButton>
    </div>
  );
}
