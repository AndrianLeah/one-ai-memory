/** "Connect an assistant": pick an app, follow its guide (design/one-ai-memory-ui.figcraft, frames "07 Collega"). */

import "../styles/connect.css";
import { ArrowLeft, ArrowUpRight, Check, ChevronDown } from "lucide-react";
import { type CSSProperties, type FormEvent, type MouseEvent, type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import { type Connection, type Connections, invalidate, request, type Session, useApi } from "../api.ts";
import {
  type Check as CheckKind,
  type Client,
  type ClientId,
  CLIENTS,
  clientById,
  clientDescription,
  clientSubtitle,
  type Copy,
  DEFAULT_CLIENT,
  GROUPS,
  isClientId,
  onboardMessage,
  placesOf,
  type Step,
  type Text,
} from "../clients.ts";
import { Button, ErrorNote, Loading, Tag, toast, withNodes } from "../components/ui.tsx";
import { useT } from "../i18n/index.ts";
import { hrefOf, onLinkClick } from "../router.ts";

export function ConnectPage() {
  const t = useT();
  const session = useApi<Session>("/api/session");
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

// ---- the picker ------------------------------------------------------------------------------

function clientFromHash(): ClientId | null {
  let id = location.hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    return null;
  }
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

/** The app picker and the selected app's guide; also used by the setup wizard's last step. */
export function ClientPicker({ mcpUrl }: { mcpUrl: string }) {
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
          <GuideView key={client.id} client={client} mcpUrl={mcpUrl} onPlace={(event, id) => choose(event, id, false)} />
        </div>
      </div>
    </div>
  );
}

function ClientAvatar({ client, size }: { client: Client; size: number }) {
  // Initials in the label size (13), "</>" in the smallest (12), the "+" of another app in the body size.
  const fontSize = client.initials === "+" ? 16 : client.initials.length > 2 ? 12 : 13;
  const style = {
    "--avatar-bg": client.color,
    "--avatar-ink": client.ink,
    width: size,
    height: size,
    fontSize,
  } as CSSProperties;
  return (
    <span className={`client-avatar${client.color === "var(--surface-sunken)" ? " plain" : ""}`} style={style} aria-hidden>
      {client.initials}
    </span>
  );
}

// ---- the guide -------------------------------------------------------------------------------

/** The token a guide created: its connection (for the check), its name and its value, shown once. */
interface CreatedToken {
  id: string;
  name: string;
  value: string;
}

function GuideView({ client, mcpUrl, onPlace }: { client: Client; mcpUrl: string; onPlace: (event: MouseEvent<HTMLAnchorElement>, id: ClientId) => void }) {
  const t = useT();
  const titleId = useId();
  const [token, setToken] = useState<CreatedToken | null>(null);
  const guide = client.guide(mcpUrl, t);
  const places = placesOf(client);

  return (
    <section className="card client-detail" aria-labelledby={titleId}>
      <header className="client-head">
        <ClientAvatar client={client} size={32} />
        <div>
          <h2 id={titleId} className="client-name">
            {client.name(t)}
          </h2>
          <p className="client-desc">{clientDescription(client, t)}</p>
        </div>
      </header>

      {places.length > 0 && (
        <nav className="client-places" aria-label={t("connect.placesLabel", { app: t(`connect.group.${client.group}`) })}>
          {places.map((place) => (
            <a
              key={place.id}
              href={`#${place.id}`}
              className={place.id === client.id ? "active" : undefined}
              aria-current={place.id === client.id ? "page" : undefined}
              onClick={(event) => onPlace(event, place.id)}
            >
              {clientSubtitle(place, t)}
            </a>
          ))}
        </nav>
      )}

      <ol className="client-steps" role="list">
        {guide.steps.map((step, i) => (
          <StepItem key={i} n={i + 1} step={step} token={token} onToken={setToken} />
        ))}
      </ol>

      <ConnectionCheck kind={guide.check} app={(client.short ?? client.name)(t)} tokenId={token?.id ?? null} />

      {guide.manual && (
        <details className="client-manual">
          <summary>
            <span>{t("connect.manual")}</span>
            <ChevronDown size={16} aria-hidden />
          </summary>
          <div className="client-manual-body">
            {guide.manual.map((manual, i) => (
              <div key={i} className="client-code">
                <h3 className="client-label">
                  <RichText value={manual.label} />
                </h3>
                {manual.snippets.map((snippet) => (
                  <Snippet key={snippet} value={snippet} />
                ))}
                {manual.after && (
                  <p className="client-after">
                    <RichText value={manual.after} />
                  </p>
                )}
              </div>
            ))}
          </div>
        </details>
      )}

      {guide.note && (
        <div className="client-note">
          {guide.note.lead && (
            <p className="client-note-lead">
              <RichText value={guide.note.lead} />
            </p>
          )}
          {guide.note.lines.map((line, i) => (
            <p key={i}>
              <RichText value={line} />
            </p>
          ))}
        </div>
      )}
    </section>
  );
}

function StepItem({ n, step, token, onToken }: { n: number; step: Step; token: CreatedToken | null; onToken: (token: CreatedToken) => void }) {
  const t = useT();
  const uses = step.uses && token ? step.uses(token.value) : [];
  const copies: Copy[] = [...(step.copy ?? []), ...uses];
  return (
    <li>
      <span className="client-step-n" aria-hidden>
        {n}
      </span>
      <div className="client-step-body">
        <p className="client-step-title">
          <RichText value={step.title} />
        </p>
        {step.text && (
          <p className="client-step-text">
            <RichText value={step.text} />
          </p>
        )}
        {uses.length > 0 && <p className="client-step-text">{t("connect.token.onlyNow")}</p>}
        {(step.action || step.token || copies.length > 0) && (
          <div className="client-step-extra">
            {step.action && (
              <OutLink href={step.action.href} className="btn btn-primary client-step-action">
                {step.action.label}
                <ArrowUpRight size={16} aria-hidden />
              </OutLink>
            )}
            {step.token && <TokenForm name={step.token.name} token={token} onCreated={onToken} />}
            {copies.map((copy, i) => (
              <Snippet key={i} value={copy.value} prose={copy.prose} primary={copy.primary} shown={copy.shown} />
            ))}
          </div>
        )}
      </div>
    </li>
  );
}

/** A token for a cloud agent (src/tokens.ts): its name filled in, then the token, shown in the step that uses it. */
function TokenForm({ name: initial, token, onCreated }: { name: string; token: CreatedToken | null; onCreated: (token: CreatedToken) => void }) {
  const t = useT();
  const [name, setName] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (token) {
    return (
      <p className="client-status client-status-success">
        <span className="client-status-dot" aria-hidden />
        {t("connect.token.created", { name: token.name })}
      </p>
    );
  }

  const create = async (event: FormEvent) => {
    event.preventDefault();
    const label = name.trim();
    if (!label || busy) return;
    setBusy(true);
    setError(null);
    try {
      const created = await request<{ id: string; label: string; token: string }>("POST", "/api/connections/tokens", { label });
      onCreated({ id: created.id, name: created.label, value: created.token });
      invalidate("/api/connections");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="client-token" onSubmit={create}>
      <div className="client-token-row">
        <input className="input" aria-label={t("connect.token.nameLabel")} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        <Button kind="primary" type="submit" busy={busy} disabled={!name.trim()}>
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

// ---- the check ---------------------------------------------------------------------------------

type CheckStatus = { state: "waiting" } | { state: "connected"; connection: Connection } | { state: "stopped" };

/** Every 5 seconds for a minute, then every 20, for 10 minutes: one KV list per poll, about 40 a wait. */
const POLL_FAST = 5_000;
const POLL_SLOW = 20_000;
const FAST_FOR = 60_000;
const STOP_AFTER = 600_000;

/** The connections' last use when the guide opened, by id: what changed since is the new connection. */
type Snapshot = Map<string, string | null>;

function connectedOne(kind: CheckKind, connections: Connection[], before: Snapshot, tokenId: string | null): Connection | null {
  for (const connection of connections) {
    if (kind === "new" && connection.kind === "oauth" && !before.has(connection.id)) return connection;
    if (kind === "token" && connection.id === tokenId && connection.lastUsed) return connection;
    if (kind === "used" && connection.kind === "oauth" && connection.lastUsed && connection.lastUsed !== before.get(connection.id)) return connection;
  }
  return null;
}

/**
 * Watches GET /api/connections while the guide is open and the page visible, and says when
 * the app is connected. A token check waits for its token before it starts asking.
 */
function useConnectionCheck(kind: CheckKind, tokenId: string | null): [CheckStatus, () => void] {
  const [status, setStatus] = useState<CheckStatus>({ state: "waiting" });
  const [round, setRound] = useState(0);
  const snapshot = useRef<Snapshot | null>(null);
  const armed = kind !== "token" || tokenId !== null;

  // What was there when the guide opened, so an older connection isn't taken for the new one.
  useEffect(() => {
    let gone = false;
    request<Connections>("GET", "/api/connections")
      .then((data) => {
        if (!gone && !snapshot.current) snapshot.current = new Map(data.connections.map((c) => [c.id, c.lastUsed]));
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, []);

  useEffect(() => {
    if (!armed) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const started = Date.now();
    const tick = async () => {
      const elapsed = Date.now() - started;
      if (elapsed >= STOP_AFTER) {
        setStatus({ state: "stopped" });
        return;
      }
      if (document.visibilityState === "visible") {
        try {
          const data = await request<Connections>("GET", "/api/connections");
          if (stopped) return;
          if (!snapshot.current) snapshot.current = new Map(data.connections.map((c) => [c.id, c.lastUsed]));
          const found = connectedOne(kind, data.connections, snapshot.current, tokenId);
          if (found) {
            setStatus({ state: "connected", connection: found });
            invalidate("/api/connections");
            return;
          }
        } catch {
          // A failed poll is tried again at the next tick.
        }
      }
      if (!stopped) timer = setTimeout(tick, Date.now() - started < FAST_FOR ? POLL_FAST : POLL_SLOW);
    };
    setStatus({ state: "waiting" });
    timer = setTimeout(tick, POLL_FAST);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [armed, kind, tokenId, round]);

  return [status, () => setRound((n) => n + 1)];
}

function ConnectionCheck({ kind, app, tokenId }: { kind: CheckKind; app: string; tokenId: string | null }) {
  const t = useT();
  const [status, again] = useConnectionCheck(kind, tokenId);
  const connections = (
    <a href={hrefOf({ page: "connections" })} onClick={onLinkClick}>
      {t("connect.check.connections")}
    </a>
  );

  let title: ReactNode;
  let text: ReactNode;
  let mark: ReactNode = null;
  if (status.state === "connected") {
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
    <div className={`client-check client-check-${status.state}`}>
      <div className="client-check-text" role="status">
        <p className="client-check-title">
          {mark}
          {title}
        </p>
        <p>{text}</p>
      </div>
      {status.state === "stopped" && (
        <Button kind="secondary" onClick={again}>
          {t("connect.check.again")}
        </Button>
      )}
    </div>
  );
}

// ---- shared pieces ---------------------------------------------------------------------------

/** https links open in a new tab; app links (cursor:, vscode:, lmstudio:) stay plain. */
function OutLink({ href, className, children }: { href: string; className: string; children: ReactNode }) {
  const t = useT();
  if (!href.startsWith("https://")) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }
  return (
    <a href={href} className={className} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="sr-only"> {t("connect.newTab")}</span>
    </a>
  );
}

/** A text with {placeholders} shown as inline code. */
function RichText({ value }: { value: Text }) {
  if (typeof value === "string") return value;
  return withNodes(value.text, Object.fromEntries(Object.entries(value.code).map(([name, code]) => [name, <code>{code}</code>])));
}

/**
 * A block to copy: code (Geist Mono) or, with `prose`, a sentence to paste. `shown` is what the
 * box says when the copy holds more (a message followed by a whole AGENTS.md section).
 */
export function Snippet({ value, prose = false, primary = false, shown }: { value: string; prose?: boolean; primary?: boolean; shown?: string }) {
  const textId = useId();
  const selectText = () => {
    const text = document.getElementById(textId);
    if (text) window.getSelection()?.selectAllChildren(text);
  };
  return (
    <div className={`client-snippet${prose ? " client-snippet-prose" : ""}`}>
      {prose ? (
        <p id={textId} className="client-snippet-text">
          {shown ?? value}
        </p>
      ) : (
        <pre id={textId} className="client-snippet-text">
          <code>{value}</code>
        </pre>
      )}
      <CopyButton value={value} primary={primary} describedBy={textId} onFail={selectText} />
    </div>
  );
}

/** "Copia", then "Copiato" for 2 seconds; described by the text it copies, so each one is told apart. */
function CopyButton({ value, primary, describedBy, onFail }: { value: string; primary: boolean; describedBy: string; onFail: () => void }) {
  const t = useT();
  const [copiedAt, setCopiedAt] = useState(0);
  useEffect(() => {
    if (!copiedAt) return;
    const timer = setTimeout(() => setCopiedAt(0), 2000);
    return () => clearTimeout(timer);
  }, [copiedAt]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedAt(Date.now());
    } catch {
      onFail();
      toast(t("connect.copyFailed"), "danger");
    }
  };
  return (
    <Button kind={primary ? "primary" : "secondary"} className="client-copy" aria-describedby={describedBy} onClick={copy}>
      {copiedAt > 0 && <Check size={15} aria-hidden />}
      <span aria-live="polite">{copiedAt > 0 ? t("connect.copied") : t("connect.copy")}</span>
    </Button>
  );
}
