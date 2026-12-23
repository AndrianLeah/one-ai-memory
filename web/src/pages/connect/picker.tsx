/** The app picker and the selected app's guide, for "Connect an assistant" and the setup's last step. */

import "../../styles/connect.css";
import { type MouseEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { type ClientId, CLIENTS, clientById, clientSubtitle, DEFAULT_CLIENT, GROUPS, isClientId, onboardMessage } from "../../clients.ts";
import { Snippet } from "../../components/snippet.tsx";
import { Tag } from "../../components/ui.tsx";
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

  /** A row of the list, or a tab of the guide: `fromList` brings the guide into view on one-column screens. */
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
      {/* For any app already connected: one message makes it load the memory, keep it on and show that it works. */}
      <section className="client-onboard" aria-labelledby={onboardId}>
        <div className="client-onboard-text">
          <h2 id={onboardId} className="client-onboard-title">
            {t("connect.onboard.title")}
          </h2>
          <p>{t("connect.onboard.text")}</p>
        </div>
        <Snippet value={onboardMessage(t)} prose primary />
      </section>

      <div className="client-layout">
        <nav ref={listRef} className="card client-list" aria-label={t("connect.listLabel")}>
          {GROUPS.map((group) => (
            <div key={group} className="client-group">
              <h2 className="eyebrow client-group-label">{t(`connect.group.${group}`)}</h2>
              <ul>
                {CLIENTS.filter((c) => c.group === group).map((c) => (
                  <li key={c.id}>
                    <a
                      href={`#${c.id}`}
                      className={`client-row${c.id === selected ? " active" : ""}`}
                      aria-current={c.id === selected ? "true" : undefined}
                      onClick={(event) => choose(event, c.id, true)}
                    >
                      <ClientAvatar client={c} size={32} />
                      <span className="client-row-text">
                        <span className="client-row-name">{c.name(t)}</span>
                        <span className="client-row-meta">
                          <Tag>{t(`connect.effort.${c.effort}`)}</Tag>
                          <span className="client-row-sub">{clientSubtitle(c, t)}</span>
                        </span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div ref={detailRef} className="client-main">
          {/* Keyed by app: a guide's token and check start over when another app is picked. */}
          <GuideView key={client.id} client={client} mcpUrl={mcpUrl} inSetup={inSetup} onPlace={(event, id) => choose(event, id, false)} />
        </div>
      </div>
    </div>
  );
}
