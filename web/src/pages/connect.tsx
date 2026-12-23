/** "Connect an assistant": pick an app, follow its guide (design/one-ai-memory-ui.figcraft, frames "07 Collega"). */

import { ArrowLeft } from "lucide-react";
import { useApi } from "../api/index.ts";
import { ErrorNote, Loading } from "../components/ui.tsx";
import { useT } from "../i18n/index.ts";
import { hrefOf, onLinkClick } from "../router.ts";
import { ClientPicker } from "./connect/picker.tsx";

export function ConnectPage() {
  const t = useT();
  const session = useApi("GET /api/session");
  return (
    <div className="page-wide">
      <header className="page-head">
        <div>
          <h1>{t("connect.title")}</h1>
          <p className="page-lede">{t("connect.lede")}</p>
        </div>
        <a className="btn btn-secondary" href={hrefOf({ page: "connections" })} onClick={onLinkClick} aria-label={t("connect.backLabel")}>
          <ArrowLeft size={16} aria-hidden />
          {t("connect.back")}
        </a>
      </header>
      {session.error && <ErrorNote error={session.error} onRetry={session.reload} />}
      {!session.data && !session.error && <Loading />}
      {session.data && <ClientPicker mcpUrl={session.data.mcpUrl} />}
    </div>
  );
}
