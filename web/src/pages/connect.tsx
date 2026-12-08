/** "Connect an assistant": pick an app, get its ready-made instructions (design/mockup/*-07-collega-*.png). */

import "../styles/connect.css";
import { ArrowLeft, ArrowUpRight, Check } from "lucide-react";
import { type CSSProperties, type FormEvent, type MouseEvent, type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import { invalidate, request, type Session, useApi } from "../api.ts";
import {
  type Block,
  type Client,
  type ClientId,
  CLIENTS,
  clientById,
  clientDescription,
  clientSubtitle,
  DEFAULT_CLIENT,
  GROUPS,
  isClientId,
  type Step,
  type Text,
  TOKEN_VARIABLE,
} from "../clients.ts";
import { Button, ErrorNote, Loading, toast, withNodes } from "../components/ui.tsx";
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

/** The selected app lives in the URL hash (#claude, #codex…), so a link can point to one app. */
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

/** The app picker and the selected app's instructions; also used by the setup wizard's last step. */
export function ClientPicker({ mcpUrl }: { mcpUrl: string }) {
  const t = useT();
  const [selected, select] = useSelectedClient();
  const listRef = useRef<HTMLElement>(null);
  const detailRef = useRef<HTMLElement>(null);
  const titleId = useId();
  const prefsId = useId();
  const client = clientById(selected);

  const choose = (event: MouseEvent<HTMLAnchorElement>, id: ClientId) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; // new tab: keep the link
    event.preventDefault();
    select(id);
    // One column (narrow screens): the instructions are below the list, bring them into view.
    const list = listRef.current;
    const detail = detailRef.current;
    if (list && detail && detail.getBoundingClientRect().top >= list.getBoundingClientRect().bottom - 1) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      detail.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
  };

  return (
    <div className="client-picker">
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
                      onClick={(event) => choose(event, c.id)}
                    >
                      <ClientAvatar client={c} size={32} />
                      <span className="client-row-text">
                        <span className="client-row-name">{c.name(t)}</span>
                        <span className="client-row-sub">{clientSubtitle(c, t)}</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="client-main">
          <section ref={detailRef} className="card client-detail" aria-labelledby={titleId}>
            <header className="client-head">
              <ClientAvatar client={client} size={32} />
              <div>
                <h2 id={titleId} className="client-name">
                  {client.name(t)}
                </h2>
                <p className="client-desc">{clientDescription(client, t)}</p>
              </div>
            </header>
            {client.guide(mcpUrl, t).map((block, i) => (
              <GuideBlock key={`${client.id}-${i}`} block={block} />
            ))}
          </section>

          <section className="card client-prefs" aria-labelledby={prefsId}>
            <h2 id={prefsId} className="client-prefs-title">
              {t("connect.prefs.title")}
            </h2>
            <p className="client-prefs-text">{t("connect.prefs.text")}</p>
            <Snippet value={t("connect.prefs.instruction")} prose />
          </section>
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

// ---- the instructions ------------------------------------------------------------------------

function GuideBlock({ block }: { block: Block }) {
  switch (block.type) {
    case "action":
      return (
        <div className="client-action">
          <div className="client-action-text">
            <h3>{block.title}</h3>
            <p>{block.text}</p>
          </div>
          <OutLink href={block.href} className="btn btn-primary client-action-btn">
            {block.label}
            <ArrowUpRight size={16} aria-hidden />
          </OutLink>
        </div>
      );
    case "paste":
      return (
        <div className="client-action client-paste">
          <div className="client-action-text">
            <h3>{block.title}</h3>
            <p>{block.text}</p>
          </div>
          <Snippet value={block.value} prose={!block.mono} primary />
        </div>
      );
    case "steps":
      return (
        <ol className="client-steps" role="list">
          {block.steps.map((step, i) => (
            <StepItem key={i} n={i + 1} step={step} />
          ))}
        </ol>
      );
    case "code":
      return (
        <div className="client-code">
          <h3 className="eyebrow client-label">
            <RichText value={block.label} />
          </h3>
          {block.snippets.map((snippet) => (
            <Snippet key={snippet} value={snippet} />
          ))}
          {block.after && (
            <p className="client-after">
              <RichText value={block.after} />
            </p>
          )}
        </div>
      );
    case "note":
      return (
        <div className="client-note">
          {block.lead && (
            <p className="client-note-lead">
              <RichText value={block.lead} />
            </p>
          )}
          {block.lines.map((line, i) => (
            <p key={i}>
              <RichText value={line} />
            </p>
          ))}
        </div>
      );
    case "address":
      return (
        <div className="client-code">
          <h3 className="eyebrow client-label">{block.label}</h3>
          <Snippet value={block.url} />
        </div>
      );
    case "token":
      return <TokenBlock />;
  }
}

/** A token for a cloud agent (src/tokens.ts): a name, then the token, shown once. */
function TokenBlock() {
  const t = useT();
  const textId = useId();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState<string | null>(null);

  const create = async (event: FormEvent) => {
    event.preventDefault();
    const label = name.trim();
    if (!label || busy) return;
    setBusy(true);
    try {
      const created = await request<{ token: string }>("POST", "/api/connections/tokens", { label });
      setToken(created.token);
      invalidate("/api/connections");
    } catch (e) {
      toast((e as Error).message, "danger");
    } finally {
      setBusy(false);
    }
  };

  if (token) {
    return (
      <div className="client-action client-paste">
        <div className="client-action-text">
          <h3>{t("connect.cloud.createdTitle")}</h3>
          <p>{withNodes(t("connect.cloud.createdText"), { variable: <code>{TOKEN_VARIABLE}</code> })}</p>
        </div>
        <Snippet value={token} primary />
        <Button
          kind="ghost"
          className="client-token-again"
          onClick={() => {
            setToken(null);
            setName("");
          }}
        >
          {t("connect.cloud.createAnother")}
        </Button>
      </div>
    );
  }
  return (
    <form className="client-action client-paste client-token" onSubmit={create}>
      <div className="client-action-text">
        <h3>{t("connect.cloud.createTitle")}</h3>
        <p id={textId}>{t("connect.cloud.createText")}</p>
      </div>
      <div className="client-token-row">
        <input
          className="input"
          aria-label={t("connect.cloud.nameLabel")}
          aria-describedby={textId}
          placeholder={t("connect.cloud.namePlaceholder")}
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
        />
        <Button kind="primary" type="submit" busy={busy} disabled={!name.trim()}>
          {t("connect.cloud.create")}
        </Button>
      </div>
    </form>
  );
}

function StepItem({ n, step }: { n: number; step: Step }) {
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
        {step.link && (
          <p className="client-step-text">
            <OutLink href={step.link.href} className="client-link">
              {step.link.label}
              <ArrowUpRight size={14} aria-hidden />
            </OutLink>
          </p>
        )}
        {step.copy && <Snippet value={step.copy} />}
      </div>
    </li>
  );
}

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

/** A block to copy: code (Geist Mono) or, with `prose`, a sentence to paste. */
export function Snippet({ value, prose = false, primary = false }: { value: string; prose?: boolean; primary?: boolean }) {
  const textId = useId();
  const selectText = () => {
    const text = document.getElementById(textId);
    if (text) window.getSelection()?.selectAllChildren(text);
  };
  return (
    <div className={`client-snippet${prose ? " client-snippet-prose" : ""}`}>
      {prose ? (
        <p id={textId} className="client-snippet-text">
          {value}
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
