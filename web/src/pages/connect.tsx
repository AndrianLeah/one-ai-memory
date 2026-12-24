/** "Connect an assistant": pick an app, follow its guide (design/one-ai-memory-ui.figcraft). */

import { ChevronLeft } from "lucide-react";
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
      <a className="back-link" href={hrefOf({ page: "connections" })} onClick={onLinkClick} aria-label={t("connect.backLabel")}>
        <ChevronLeft size={16} aria-hidden /> {t("connect.back")}
      </a>
      <header className="page-head">
        <div>
          <h1>{t("connect.title")}</h1>
          <p className="page-lede">{t("connect.lede")}</p>
        </div>
      </header>
      {session.error && <ErrorNote error={session.error} onRetry={session.reload} />}
      {!session.data && !session.error && <Loading />}
      {session.data && <ClientPicker mcpUrl={session.data.mcpUrl} />}
    </div>
  );
}
