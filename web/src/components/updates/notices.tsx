/** What every page says about new versions: the banner for a security fix, and a word once an update is done. */

import { ShieldAlert, X } from "lucide-react";
import { useEffect } from "react";
import type { VersionStatus } from "../../api/index.ts";
import { t, useT } from "../../i18n/index.ts";
import { hrefOf, onLinkClick, useRoute } from "../../router.ts";
import { toast } from "../../toast.ts";
import { dismissSecurityBanner, newlyUpdated, updateAvailable, useDismissedSecurity, useProgress } from "../../version.ts";
import { IconButton } from "../ui.tsx";

/** Once per page load: "Updated to <version>" when this browser last saw an older version. */
export function useUpdatedToast(status: VersionStatus | undefined): void {
  const current = status?.current;
  useEffect(() => {
    if (!current) return;
    const updated = newlyUpdated(current);
    if (updated) toast(t("app.update.done", { version: updated }), "success");
  }, [current]);
}

/** Only for security fixes, on every page but Settings (its Version card says it already). */
export function SecurityBanner({ status }: { status: VersionStatus | undefined }) {
  const t = useT();
  const route = useRoute();
  const dismissed = useDismissedSecurity();
  const progress = useProgress(status);
  const latest = status?.latest;
  if (!status || !latest || !status.security || !updateAvailable(status, progress)) return null;
  if (dismissed === latest || route.page === "settings") return null;
  return (
    <aside className="update-banner" aria-label={t("app.banner.security.label")}>
      <ShieldAlert size={16} className="update-banner-icon" aria-hidden />
      <p className="update-banner-text">
        <strong>{t("app.banner.security.title")}</strong> {t("app.banner.security.text", { version: latest })}
      </p>
      <a href={hrefOf({ page: "settings" })} onClick={onLinkClick} className="btn btn-primary update-banner-action">
        {t("app.banner.security.action")}
      </a>
      <IconButton label={t("app.banner.security.dismiss")} onClick={() => dismissSecurityBanner(latest)}>
        <X size={16} />
      </IconButton>
    </aside>
  );
}
