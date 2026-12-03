/** Connessioni: every assistant that can use the memory, its permissions, its recent use. */

import { Copy } from "lucide-react";
import { type CSSProperties, useState } from "react";
import { type Change, type Connection, type Connections, invalidate, request, useApi } from "../api.ts";
import { AssistantBadge, assistantOf } from "../assistants.tsx";
import { Button, Dialog, ErrorNote, Loading, Tag, toast } from "../components/ui.tsx";
import { ago, shortDate } from "../time.ts";

export function ConnectionsPage() {
  const data = useApi<Connections>("/api/connections");
  const recent = useApi<{ commits: Change[] }>("/api/history?limit=8");
  const [connecting, setConnecting] = useState(false);

  return (
    <div className="page-wide">
      <header className="page-head">
        <div>
          <h1>Connessioni</h1>
          <p className="page-lede">Gli assistenti che usano la tua memoria, ognuno con il suo nome, i suoi permessi e la sua storia.</p>
        </div>
        <Button kind="primary" onClick={() => setConnecting(true)}>
          Collega un assistente
        </Button>
      </header>

      {data.error && <ErrorNote error={data.error} onRetry={data.reload} />}
      {!data.data && !data.error && <Loading />}
      {data.data && (
        <div className="connection-grid">
          {data.data.connections.map((connection) => (
            <ConnectionCard key={connection.id} connection={connection} />
          ))}
          <section className="card connect-card">
            <h2 className="card-title">{data.data.connections.length ? "Collega un altro assistente" : "Collega il primo assistente"}</h2>
            <p className="muted small">Aggiungi questo indirizzo come connettore in Claude, ChatGPT, Gemini CLI o Codex.</p>
            <CopyField value={data.data.mcpUrl} />
            <button type="button" className="link-button" onClick={() => setConnecting(true)}>
              Istruzioni per ogni assistente
            </button>
          </section>
        </div>
      )}

      <section className="card recent-card">
        <h2 className="card-title">Attività recente</h2>
        {recent.data && recent.data.commits.length === 0 && <p className="muted">Ancora nessuna modifica.</p>}
        <ul className="recent">
          {recent.data?.commits.map((c) => (
            <li key={c.sha}>
              <AssistantBadge name={c.client === "web" ? "Tu" : c.label} client={c.client} size={30} />
              <span className="recent-text">
                <strong>{c.client === "web" ? "Tu" : c.label}</strong> · {c.subject}
              </span>
              <span className="muted small">{ago(c.date)}</span>
            </li>
          ))}
        </ul>
        <p className="muted small">Qui compaiono le modifiche. Le letture non lasciano traccia nel repository: per ogni connessione vedi solo quando è stata usata l'ultima volta.</p>
      </section>

      {data.data && <ConnectDialog open={connecting} onClose={() => setConnecting(false)} url={data.data.mcpUrl} />}
    </div>
  );
}

function ConnectionCard({ connection }: { connection: Connection }) {
  const [revoking, setRevoking] = useState(false);
  const [busy, setBusy] = useState(false);
  const color = assistantOf(connection.label, connection.clientName).color;
  const max = Math.max(1, ...connection.activity);

  const revoke = async () => {
    setBusy(true);
    try {
      await request("POST", "/api/connections/revoke", { id: connection.id });
      toast(`${connection.label} scollegato`);
      invalidate("/api/connections");
    } catch (e) {
      toast((e as Error).message, "danger");
    } finally {
      setBusy(false);
      setRevoking(false);
    }
  };

  return (
    <section className="card connection-card">
      <header className="connection-head">
        <AssistantBadge name={connection.label} client={connection.clientName} size={44} />
        <span className="connection-name">
          <strong>{connection.label}</strong>
          <span className="muted small">
            {connection.clientName && connection.clientName !== connection.label ? `${connection.clientName} · ` : ""}collegata il{" "}
            {shortDate(connection.createdAt)}
          </span>
        </span>
        <Tag tone={connection.canWrite ? "accent" : "neutral"}>{connection.canWrite ? "Lettura e scrittura" : "Sola lettura"}</Tag>
      </header>
      <div
        className="bars"
        role="img"
        aria-label={`Uso negli ultimi 14 giorni: ${connection.activity.filter(Boolean).length} giorni attivi`}
        style={{ "--bar-color": color } as CSSProperties}
      >
        {connection.activity.map((value, i) => (
          <span key={i} className={value ? "bar" : "bar bar-empty"} style={{ "--h": value / max } as CSSProperties} />
        ))}
      </div>
      <footer className="connection-foot">
        <span className="small">
          <span className="muted">Ultimo uso:</span> {connection.lastUsed ? ago(connection.lastUsed) : "non ancora"}
        </span>
        <Button kind="ghost" onClick={() => setRevoking(true)}>
          Revoca
        </Button>
      </footer>
      <Dialog
        open={revoking}
        onClose={() => setRevoking(false)}
        title={`Revocare ${connection.label}?`}
        footer={
          <>
            <Button kind="ghost" onClick={() => setRevoking(false)}>
              Annulla
            </Button>
            <Button kind="danger" busy={busy} onClick={revoke}>
              Revoca
            </Button>
          </>
        }
      >
        <p>L'assistente perde subito l'accesso alla memoria. Per ricollegarlo dovrà rifare il consenso e il login con GitHub.</p>
      </Dialog>
    </section>
  );
}

function CopyField({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="copy-field">
      <code>{value}</code>
      <Button
        kind="secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            toast("Copia non riuscita: seleziona il testo e copialo a mano", "danger");
          }
        }}
      >
        <Copy size={15} aria-hidden /> {copied ? "Copiato" : "Copia"}
      </Button>
    </div>
  );
}

function ConnectDialog({ open, onClose, url }: { open: boolean; onClose: () => void; url: string }) {
  return (
    <Dialog open={open} onClose={onClose} title="Collega un assistente" wide footer={<Button kind="primary" onClick={onClose}>Fatto</Button>}>
      <p>
        Alla prima connessione si apre la pagina di consenso: dai un nome riconoscibile, per esempio «Claude lavoro», e accedi con GitHub.
      </p>
      <CopyField value={url} />
      <dl className="howto">
        <dt>Claude (web e app)</dt>
        <dd>Impostazioni → Connettori → Aggiungi connettore personalizzato → incolla l'indirizzo. Da fare su ogni account.</dd>
        <dt>Claude Code</dt>
        <dd>
          <code className="block">claude mcp add --transport http --scope user memoria {url}</code>
          poi <code>/mcp</code> dentro Claude Code per il login.
        </dd>
        <dt>ChatGPT</dt>
        <dd>Impostazioni → App e connettori → attiva la modalità sviluppatore, poi crea un connettore con questo indirizzo e autenticazione OAuth.</dd>
        <dt>Gemini CLI</dt>
        <dd>
          In <code>~/.gemini/settings.json</code>:
          <code className="block">{`{ "mcpServers": { "memoria": { "httpUrl": "${url}" } } }`}</code>
          poi <code>/mcp auth memoria</code>.
        </dd>
        <dt>Codex CLI</dt>
        <dd>
          <code className="block">codex mcp add memoria --url {url}</code>
          poi <code>codex mcp login memoria</code>.
        </dd>
      </dl>
      <p className="muted small">Ogni connessione compare poi qui con il nome che le hai dato, e puoi revocarla in qualsiasi momento.</p>
    </Dialog>
  );
}
