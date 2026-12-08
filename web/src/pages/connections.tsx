/** Connections: every assistant that can use the memory, its permissions, its recent use. */

import { ArrowRight, Ellipsis } from "lucide-react";
import { type CSSProperties, type FormEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { type Change, type Connection, type Connections, invalidate, type MemoryIndex, request, useApi } from "../api.ts";
import { type Assistant, AssistantBadge, assistantOf } from "../assistants.tsx";
import { type ClientId, TOKEN_VARIABLE } from "../clients.ts";
import { Button, Dialog, ErrorNote, Loading, Tag, toast, useDismiss, withNodes } from "../components/ui.tsx";
import { getLang, type MessageKey, t, tn, useT } from "../i18n/index.ts";
import { hrefOf, onLinkClick } from "../router.ts";
import { ago, shortDate } from "../time.ts";
import { Snippet } from "./connect.tsx";

/** A few of the apps the connect page knows, shown on the invitation card. */
const SAMPLE_APPS = ["Claude", "ChatGPT", "Codex", "Gemini"];
/** How many more apps the connect page lists (Cursor, Grok Build, VS Code, LM Studio, Claude Code, Antigravity). */
const MORE_APPS = 6;

export function ConnectionsPage() {
  const t = useT();
  const data = useApi<Connections>("/api/connections");
  const recent = useApi<{ commits: Change[] }>("/api/history?limit=8");
  const connectHref = hrefOf({ page: "connect" });

  return (
    <div className="page-wide">
      <header className="page-head">
        <div>
          <h1>{t("app.title.connections")}</h1>
          <p className="page-lede">{t("app.connections.lede")}</p>
        </div>
        <a className="btn btn-primary" href={connectHref} onClick={onLinkClick}>
          {t("app.title.connect")}
        </a>
      </header>

      {data.error && <ErrorNote error={data.error} onRetry={data.reload} />}
      {!data.data && !data.error && <Loading />}
      {data.data && (
        <div className="connection-grid">
          {data.data.connections.map((connection) => (
            <ConnectionCard key={connection.id} connection={connection} />
          ))}
          <section className="card connect-card">
            <h2 className="card-title">{data.data.connections.length ? t("app.connections.connectAnother") : t("app.connections.connectFirst")}</h2>
            <p className="connect-card-text">{t("app.connections.connectText")}</p>
            <div className="connect-card-foot">
              <span className="badge-stack" aria-hidden>
                {SAMPLE_APPS.map((name) => (
                  <AssistantBadge key={name} name={name} size={32} />
                ))}
                <span className="badge badge-more">+{MORE_APPS}</span>
              </span>
              <a className="btn btn-primary" href={connectHref} onClick={onLinkClick}>
                {t("app.connections.chooseApp")} <ArrowRight size={16} aria-hidden />
              </a>
            </div>
          </section>
        </div>
      )}

      <section className="card recent-card">
        <h2 className="card-title">{t("app.connections.recent")}</h2>
        {recent.error && <ErrorNote error={recent.error} onRetry={recent.reload} />}
        {!recent.data && !recent.error && <Loading />}
        {recent.data && recent.data.commits.length === 0 && <p className="muted">{t("app.connections.noChanges")}</p>}
        <ul className="recent">
          {recent.data?.commits.map((c) => {
            const who = c.client === "web" ? t("app.you") : c.label;
            return (
              <li key={c.sha}>
                <AssistantBadge name={who} client={c.client} size={32} />
                <span className="recent-text">
                  <strong>{who}</strong> · {c.subject}
                </span>
                <span className="muted small">{ago(c.date)}</span>
              </li>
            );
          })}
        </ul>
        <p className="muted small">{t("app.connections.readsNote")}</p>
        <a className="link-button" href={hrefOf({ page: "activity" })} onClick={onLinkClick}>
          {t("app.connections.allActivity")} <ArrowRight size={15} aria-hidden />
        </a>
      </section>
    </div>
  );
}

function ConnectionCard({ connection }: { connection: Connection }) {
  const t = useT();
  const [revoking, setRevoking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [accessOpen, setAccessOpen] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [name, setName] = useState(connection.label);
  const nameId = useId();
  const hintId = useId();
  // Every card has the same controls (a token's menu has Regenerate too): the connection's name describes them.
  const labelId = useId();
  const color = assistantOf(connection.label, connection.clientName).color;
  const max = Math.max(1, ...connection.activity);
  // A token has no app of its own: "Token" stands where an OAuth connection names its app.
  const client =
    connection.kind === "token" ? t("app.connections.token") : connection.clientName && connection.clientName !== connection.label ? connection.clientName : null;
  const connected = t("app.connections.connectedOn", { date: shortDate(connection.createdAt) });

  const revoke = async () => {
    setBusy(true);
    try {
      await request("POST", "/api/connections/revoke", { id: connection.id });
      toast(t("app.connections.revoked", { name: connection.label }));
      invalidate("/api/connections");
    } catch (e) {
      toast((e as Error).message, "danger");
    } finally {
      setBusy(false);
      setRevoking(false);
    }
  };

  const openRename = () => {
    setName(connection.label);
    setRenaming(true);
  };

  const rename = async (event?: FormEvent) => {
    event?.preventDefault();
    const label = name.trim();
    if (!label || label === connection.label) {
      setRenaming(false);
      return;
    }
    setBusy(true);
    try {
      await request("POST", "/api/connections/rename", { id: connection.id, label });
      toast(t("app.connections.renamed", { name: label }));
      invalidate("/api/connections");
      setRenaming(false);
    } catch (e) {
      toast((e as Error).message, "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card connection-card" aria-labelledby={labelId}>
      <header className="connection-head">
        <AssistantBadge name={connection.label} client={connection.clientName} size={32} />
        <span className="connection-name">
          <strong id={labelId}>{connection.label}</strong>
          <span className="muted small">
            {[client, connected, connection.folders && foldersLabel(connection.folders)].filter(Boolean).join(" · ")}
          </span>
        </span>
        <Tag tone={connection.mode === "read" ? "neutral" : "accent"}>{t(MODE_LABEL[connection.mode])}</Tag>
      </header>
      <div
        className="bars"
        role="img"
        aria-label={tn("app.connections.activeDays", connection.activity.filter(Boolean).length)}
        style={{ "--bar-color": color } as CSSProperties}
      >
        {connection.activity.map((value, i) => (
          <span key={i} className={value ? "bar" : "bar bar-empty"} style={{ "--h": value / max } as CSSProperties} />
        ))}
      </div>
      <footer className="connection-foot">
        <span className="connection-use">
          <span className="small">
            <span className="muted">{t("app.connections.lastUsed")}</span>{" "}
            {connection.lastUsed ? ago(connection.lastUsed) : t("app.connections.notYet")}
          </span>
          <ChatsLine connection={connection} />
        </span>
        <span className="connection-actions">
          <Button kind="ghost" onClick={() => setAccessOpen(true)} aria-describedby={labelId}>
            {t("app.connections.access")}
          </Button>
          <MoreActions
            connection={connection}
            labelId={labelId}
            onRename={openRename}
            onRegenerate={() => setRegenerating(true)}
            onRevoke={() => setRevoking(true)}
          />
        </span>
      </footer>
      <Dialog
        open={renaming}
        onClose={() => setRenaming(false)}
        title={t("app.connections.renameTitle")}
        footer={
          <>
            <Button kind="ghost" onClick={() => setRenaming(false)}>
              {t("app.common.cancel")}
            </Button>
            <Button kind="primary" busy={busy} disabled={!name.trim()} onClick={() => void rename()}>
              {t("app.connections.renameSave")}
            </Button>
          </>
        }
      >
        <form className="rename-form" onSubmit={rename}>
          <label className="rename-label" htmlFor={nameId}>
            {t("app.connections.renameLabel")}
          </label>
          <input
            id={nameId}
            className="input"
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            onFocus={(e) => e.target.select()}
            aria-describedby={hintId}
            autoFocus
          />
          <p id={hintId} className="muted small">
            {t("app.connections.renameHint")}
          </p>
        </form>
      </Dialog>
      <Dialog
        open={revoking}
        onClose={() => setRevoking(false)}
        title={t("app.connections.revokeTitle", { name: connection.label })}
        footer={
          <>
            <Button kind="ghost" onClick={() => setRevoking(false)}>
              {t("app.common.cancel")}
            </Button>
            <Button kind="danger" busy={busy} onClick={revoke}>
              {t("app.connections.revoke")}
            </Button>
          </>
        }
      >
        <p>{t(connection.kind === "token" ? "app.connections.revokeTokenText" : "app.connections.revokeText")}</p>
      </Dialog>
      <AccessDialog open={accessOpen} onClose={() => setAccessOpen(false)} connection={connection} />
      {connection.kind === "token" && <RegenerateDialog open={regenerating} onClose={() => setRegenerating(false)} connection={connection} />}
    </section>
  );
}

/** Rename, Regenerate (tokens only) and Revoke behind "…", in the account menu's style: a disclosure, not an ARIA menu. */
function MoreActions({
  connection,
  labelId,
  onRename,
  onRegenerate,
  onRevoke,
}: {
  connection: Connection;
  labelId: string;
  onRename: () => void;
  onRegenerate: () => void;
  onRevoke: () => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  useDismiss(open, useCallback(() => setOpen(false), []), root, button);
  // The picked item goes away with the menu: focus "…" first, so the dialog it opens gives the focus back there.
  const pick = (action: () => void) => () => {
    button.current?.focus();
    setOpen(false);
    action();
  };
  return (
    <div className="connection-more" ref={root}>
      <button
        ref={button}
        type="button"
        className="connection-more-btn"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={t("app.connections.more")}
        aria-describedby={labelId}
        title={t("app.connections.more")}
        onClick={() => setOpen(!open)}
      >
        <Ellipsis size={16} aria-hidden />
      </button>
      {open && (
        <div className="menu" id={panelId}>
          <button type="button" onClick={pick(onRename)}>
            {t("app.connections.rename")}
          </button>
          {connection.kind === "token" && (
            <button type="button" onClick={pick(onRegenerate)}>
              {t("app.connections.regenerateToken")}
            </button>
          )}
          <button type="button" className="menu-danger" onClick={pick(onRevoke)}>
            {t("app.connections.revoke")}
          </button>
        </div>
      )}
    </div>
  );
}

/** A new token for a token connection whose agent lost its own: confirm, then show it once. */
function RegenerateDialog({ open, onClose, connection }: { open: boolean; onClose: () => void; connection: Connection }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState<string | null>(null);

  const close = () => {
    if (busy) return; // the request can't be called back: let it finish and show its token
    setToken(null);
    onClose();
  };

  const regenerate = async () => {
    setBusy(true);
    try {
      const result = await request<{ token: string }>("POST", "/api/connections/regenerate", { id: connection.id });
      setToken(result.token);
    } catch (e) {
      toast((e as Error).message, "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title={t(token ? "app.connections.newTokenTitle" : "app.connections.regenerateTitle", { name: connection.label })}
      footer={
        token ? (
          <Button onClick={close}>{t("app.connections.regenerateDone")}</Button>
        ) : (
          <>
            <Button kind="ghost" disabled={busy} onClick={close}>
              {t("app.common.cancel")}
            </Button>
            <Button kind="primary" busy={busy} onClick={() => void regenerate()}>
              {t("app.connections.regenerate")}
            </Button>
          </>
        )
      }
    >
      {token ? (
        <>
          <p>{withNodes(t("app.connections.newTokenText"), { variable: <code>{TOKEN_VARIABLE}</code> })}</p>
          <Snippet value={token} primary />
        </>
      ) : (
        <p>{t("app.connections.regenerateText")}</p>
      )}
    </Dialog>
  );
}

/**
 * How its chats of the last two weeks went: how many read the rules (memory_context) and saved
 * or proposed something. When some skipped the rules, a link to the app's guide, whose line for
 * the app's preferences makes it read them every time.
 */
function ChatsLine({ connection }: { connection: Connection }) {
  const t = useT();
  const { chats, loaded, saved } = connection.chats;
  if (!chats) return null;
  const parts = [t("app.connections.rulesRead", { n: loaded })];
  if (connection.mode === "write") parts.push(t("app.connections.savedIn", { n: saved }));
  if (connection.mode === "propose") parts.push(t("app.connections.proposedIn", { n: saved }));
  const skipped = chats - loaded;
  const client = guideOf(connection);
  return (
    <span className="connection-chats small">
      <span>
        {tn("app.connections.chats", chats)}: {parts.join(", ")}
      </span>
      {/* One skip now and then is noise: the hint is for more than one chat in ten. */}
      {skipped * 10 > chats && (
        <a href={`${hrefOf({ page: "connect" })}${client ? `#${client}` : ""}`} onClick={onLinkClick}>
          {t("app.connections.skippedRules", { n: skipped })}
        </a>
      )}
    </span>
  );
}

const GUIDES: Partial<Record<Assistant["kind"], ClientId>> = { code: "claude-code", claude: "claude", chatgpt: "chatgpt", gemini: "gemini", codex: "codex" };

/** The connect page's guide for the app behind a connection, when it can tell which. */
function guideOf(connection: Connection): ClientId | null {
  if (connection.kind === "token") return "cloud";
  const known = GUIDES[assistantOf(connection.label, connection.clientName).kind];
  if (known) return known;
  const name = `${connection.clientName} ${connection.label}`.toLowerCase();
  if (/cursor/.test(name)) return "cursor";
  if (/vs ?code|visual studio/.test(name)) return "vscode";
  if (/lm ?studio/.test(name)) return "lmstudio";
  return null;
}

const MODE_LABEL = {
  write: "app.connections.readWrite",
  propose: "app.connections.proposes",
  read: "app.connections.readOnly",
} as const;

const OUTSIDE = "";

function foldersLabel(folders: string[]): string {
  if (!folders.length) return t("app.access.nothingElse");
  return folders.map((f) => (f === OUTSIDE ? t("app.access.outside") : f)).join(", ");
}

/** Every folder of the memory, at every depth ("projects/", "projects/work/"), and the notes outside folders. */
function foldersOf(paths: string[]): string[] {
  const all = new Set<string>();
  for (const path of paths) {
    const parts = path.split("/").slice(0, -1);
    parts.forEach((_, i) => all.add(`${parts.slice(0, i + 1).join("/")}/`));
  }
  return [OUTSIDE, ...[...all].sort((a, b) => a.localeCompare(b))];
}

/** What a connection may do and which notes it sees; a link shows what it receives at the start of a chat. */
function AccessDialog({ open, onClose, connection }: { open: boolean; onClose: () => void; connection: Connection }) {
  const t = useT();
  const index = useApi<MemoryIndex>(open ? "/api/memory" : null);
  const [mode, setMode] = useState(connection.mode);
  const [some, setSome] = useState(connection.folders !== null);
  const [folders, setFolders] = useState<string[]>(connection.folders ?? []);
  const [busy, setBusy] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const name = useId();
  useEffect(() => {
    if (!open) return setPreviewing(false);
    setMode(connection.mode);
    setSome(connection.folders !== null);
    setFolders(connection.folders ?? []);
  }, [open, connection.mode, connection.folders]);

  const choices = foldersOf((index.data?.files ?? []).map((f) => f.path));
  // "Only these folders" with none ticked would hide every note but the two always visible: ask for one instead.
  const noneChosen = some && folders.length === 0;
  const scopeNoteId = useId();
  const toggle = (folder: string) => setFolders((list) => (list.includes(folder) ? list.filter((f) => f !== folder) : [...list, folder]));

  const save = async () => {
    setBusy(true);
    try {
      await request("POST", "/api/connections/access", { id: connection.id, mode, folders: some ? folders : null });
      toast(t("app.access.saved", { name: connection.label }), "success");
      invalidate("/api/connections");
      onClose();
    } catch (e) {
      toast((e as Error).message, "danger");
    } finally {
      setBusy(false);
    }
  };

  const option = (value: Connection["mode"], title: MessageKey, text: MessageKey) => {
    const locked = value !== "read" && !connection.canWrite;
    return (
      <label className={`choice${mode === value ? " selected" : ""}${locked ? " disabled" : ""}`}>
        <input type="radio" name={`${name}-mode`} value={value} checked={mode === value} disabled={locked} onChange={() => setMode(value)} />
        <span>
          <strong>{t(title)}</strong>
          <span className="muted small">{locked ? t("app.access.connectAgain") : t(text)}</span>
        </span>
      </label>
    );
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title={t("app.access.title", { name: connection.label })}
        footer={
          <>
            <Button kind="ghost" onClick={onClose}>
              {t("app.common.cancel")}
            </Button>
            <Button kind="primary" busy={busy} disabled={noneChosen} aria-describedby={noneChosen ? scopeNoteId : undefined} onClick={save}>
              {t("app.connections.renameSave")}
            </Button>
          </>
        }
      >
        <div className="access-form">
          <fieldset className="access-group">
            <legend>{t("app.access.what")}</legend>
            {option("write", "app.access.write", "app.access.writeText")}
            {option("propose", "app.access.propose", "app.access.proposeText")}
            {option("read", "app.access.read", "app.access.readText")}
          </fieldset>
          <fieldset className="access-group">
            <legend>{t("app.access.which")}</legend>
            <span className="access-scope">
              <label>
                <input type="radio" name={`${name}-scope`} checked={!some} onChange={() => setSome(false)} /> {t("app.access.all")}
              </label>
              <label>
                <input type="radio" name={`${name}-scope`} checked={some} onChange={() => setSome(true)} /> {t("app.access.some")}
              </label>
            </span>
            {some && (
              <ul className="folder-list">
                {choices.map((folder) => (
                  <li key={folder || "outside"}>
                    <label>
                      <input type="checkbox" checked={folders.includes(folder)} onChange={() => toggle(folder)} />
                      {folder === OUTSIDE ? <span>{t("app.access.outside")}</span> : <span className="mono">{folder}</span>}
                    </label>
                  </li>
                ))}
              </ul>
            )}
            <p id={scopeNoteId} className="muted small" aria-live="polite">
              {noneChosen ? t("app.access.pickOne") : t("app.access.always")}
            </p>
          </fieldset>
          <button type="button" className="link-button" onClick={() => setPreviewing(true)}>
            {t("app.access.preview")} <ArrowRight size={15} aria-hidden />
          </button>
        </div>
      </Dialog>
      <PreviewDialog open={open && previewing} onClose={() => setPreviewing(false)} connection={connection} mode={mode} folders={some ? folders : null} />
    </>
  );
}

/** The exact text the connection would receive from memory_context with the access being chosen, and its size. */
function PreviewDialog({
  open,
  onClose,
  connection,
  mode,
  folders,
}: {
  open: boolean;
  onClose: () => void;
  connection: Connection;
  mode: Connection["mode"];
  folders: string[] | null;
}) {
  const t = useT();
  const query = new URLSearchParams({ id: connection.id, mode, folders: JSON.stringify(folders) });
  const preview = useApi<{ text: string; bytes: number }>(open ? `/api/connections/preview?${query}` : null);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      wide
      title={t("app.access.previewTitle", { name: connection.label })}
      footer={
        <Button kind="primary" onClick={onClose}>
          {t("app.access.back")}
        </Button>
      }
    >
      {preview.error && <ErrorNote error={preview.error} onRetry={preview.reload} />}
      {!preview.data && !preview.error && <Loading />}
      {preview.data && (
        <div className="access-preview">
          <p className="muted small">
            {t("app.access.previewText", {
              tokens: new Intl.NumberFormat(getLang()).format(Math.round(preview.data.bytes / 4 / 100) * 100),
              size: new Intl.NumberFormat(getLang(), { maximumFractionDigits: 1 }).format(preview.data.bytes / 1024),
            })}
          </p>
          <pre className="access-preview-text">{preview.data.text}</pre>
        </div>
      )}
    </Dialog>
  );
}
