/** The app picker and the selected app's guide, for "Connect an assistant" and the setup's last step. */

import "../../styles/connect.css";
import { type MouseEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { appsOf, type ClientId, clientById, DEFAULT_CLIENT, GROUPS, isClientId, onboardMessage } from "../../clients.ts";
import { Snippet } from "../../components/snippet.tsx";
import { useT } from "../../i18n/index.ts";
import { decoded } from "../../route.ts";
import { ClientAvatar } from "./avatar.tsx";
import { GuideView } from "./guide.tsx";

function clientFromHash(): ClientId | null {
  const id = decoded(location.hash.slice(1));
  return isClientId(id) ? id : null;
}

/** The selected app lives in the URL hash (#claude, #codex-cloud…), so a link can point to one app. */
function useSelectedClient(): [ClientId, (id: ClientId) => void] {
  const [selected, setSelected] = useState<ClientId>(() => clientFromHash() ?? DEFAULT_CLIENT);
  useEffect(() => {
    const sync = () => {
      const id = clientFromHash();
      if (id) setSelected(id);
    };
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const select = useCallback((id: ClientId) => {
    setSelected(id);
    if (location.hash !== `#${id}`) history.replaceState(history.state, "", `${location.pathname}${location.search}#${id}`);
  }, []);
  return [selected, select];
}

export function ClientPicker({ mcpUrl, inSetup = false }: { mcpUrl: string; inSetup?: boolean }) {
  const t = useT();
  const [selected, select] = useSelectedClient();
  const listRef = useRef<HTMLElement>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const onboardId = useId();
  const client = clientById(selected);

  /** A maker in the list, or a tab of its guide: `fromList` brings the guide into view on one-column screens. */
  const choose = (event: MouseEvent<HTMLAnchorElement>, id: ClientId, fromList: boolean) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; // new tab: keep the link
    event.preventDefault();
    select(id);
    const list = listRef.current;
    const detail = detailRef.current;
    if (fromList && list && detail && detail.getBoundingClientRect().top >= list.getBoundingClientRect().bottom - 1) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      detail.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
  };

  return (
    <div className="client-picker">
      <div className="client-layout">
        {/* One row per maker; its apps are the tabs of the guide beside it. */}
        <nav ref={listRef} className="client-list" aria-label={t("connect.listLabel")}>
          {GROUPS.map((group) => {
            const apps = appsOf(group);
            const active = group === client.group;
            const name = t(`connect.group.${group}`);
            // The app whose initials stand for the maker.
            const face = group === "other" ? apps.at(-1)! : group === "copilot" ? clientById("copilot-cli") : apps[0]!;
            return (
              <a
                key={group}
                href={`#${apps[0]!.id}`}
                className={`client-row${active ? " active" : ""}`}
                aria-current={active ? "true" : undefined}
                onClick={(event) => choose(event, active ? client.id : apps[0]!.id, true)}
              >
                <ClientAvatar client={face} size={40} />
                <span className="client-row-text">
                  <span className="client-row-name">{name}</span>
                  <span className="client-row-sub">
                    {apps
                      .map((app) => app.name(t))
                      .filter((app) => app !== name)
                      .join(", ")}
                  </span>
                </span>
              </a>
            );
          })}
        </nav>

        <div ref={detailRef} className="client-main">
          {/* Keyed by app: a guide's token and check start over when another app is picked. */}
          <GuideView key={client.id} client={client} mcpUrl={mcpUrl} inSetup={inSetup} onPlace={(event, id) => choose(event, id, false)} />
        </div>
      </div>

      {/* For any app already connected: one message makes it load the memory, keep it on and show that it works. */}
      <section className="client-onboard" aria-labelledby={onboardId}>
        <div className="client-onboard-text">
          <h2 id={onboardId} className="client-onboard-title">
            {t("connect.onboard.title")}
          </h2>
          <p>{t("connect.onboard.text")}</p>
        </div>
        <Snippet value={onboardMessage(t)} prose />
      </section>
    </div>
  );
}
