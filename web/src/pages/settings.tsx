/** Impostazioni: what assistants may change, the sensitive-data check, the theme, where the memory lives. */

import { ArrowRight, ExternalLink, Lock, Plus, X } from "lucide-react";
import { useState } from "react";
import { invalidate, request, type Settings, useApi } from "../api.ts";
import { AssistantBadge } from "../assistants.tsx";
import { Button, Dialog, ErrorNote, Loading, Segmented, Tag, Toggle, toast } from "../components/ui.tsx";
import { setTheme, type ThemeChoice, useTheme } from "../theme.ts";
import { ago, daysUntil, dayAndTime, longDate } from "../time.ts";

const CATEGORIES = ["Password e chiavi API", "Token e chiavi private", "Carte di pagamento", "IBAN", "Codici fiscali"];

export function SettingsPage() {
  const settings = useApi<Settings>("/api/settings");
  const { choice } = useTheme();
  const data = settings.data;

  const save = async (next: Pick<Settings, "protectedPaths" | "blockSensitive">, done: string) => {
    try {
      await request("PUT", "/api/settings", next);
      toast(done, "success");
    } catch (e) {
      toast((e as Error).message, "danger");
    } finally {
      invalidate("/api/settings", "/api/memory", "/api/file");
    }
  };

  return (
    <div className="page-wide">
      <header className="page-head">
        <div>
          <h1>Impostazioni</h1>
          <p className="page-lede">Come la memoria si protegge, dove vive e come si presenta.</p>
        </div>
      </header>
      {settings.error && <ErrorNote error={settings.error} onRetry={settings.reload} />}
      {!data && !settings.error && <Loading />}
      {data && (
        <div className="settings-grid">
          <div className="stack">
            <ProtectedPaths settings={data} save={save} />
            <SensitiveCard settings={data} save={save} />
          </div>
          <div className="stack">
            <section className="card settings-card">
              <h2 className="card-title">Aspetto</h2>
              <Segmented<ThemeChoice>
                label="Tema"
                value={choice}
                onChange={setTheme}
                options={[
                  { value: "light", label: "Chiaro" },
                  { value: "dark", label: "Scuro" },
                  { value: "system", label: "Come il sistema" },
                ]}
              />
              <p className="muted small">Vale solo per questo browser.</p>
            </section>
            <WhereCard settings={data} />
          </div>
        </div>
      )}
    </div>
  );
}

type Save = (next: Pick<Settings, "protectedPaths" | "blockSensitive">, done: string) => Promise<void>;

function ProtectedPaths({ settings, save }: { settings: Settings; save: Save }) {
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState("");

  const add = async () => {
    const path = value.trim();
    if (!path) return setAdding(false);
    await save({ protectedPaths: [...settings.protectedPaths, path], blockSensitive: settings.blockSensitive }, `${path} ora è protetto`);
    setValue("");
    setAdding(false);
  };

  return (
    <section className="card settings-card">
      <h2 className="card-title">Regole protette</h2>
      <p className="muted">Solo tu puoi modificare questi file e cartelle. Le AI propongono le modifiche, e tu le approvi.</p>
      <div className="chips">
        {settings.protectedPaths.map((path) => (
          <span key={path} className="chip mono">
            <Lock size={14} aria-hidden />
            {path}
            <button
              type="button"
              className="chip-remove"
              aria-label={`Togli la protezione a ${path}`}
              onClick={() => {
                const warning =
                  path === "context.md"
                    ? "Togliere la protezione a context.md? Ogni assistente con permesso di modifica potrà cambiare o cancellare le tue regole globali."
                    : `Togliere la protezione a ${path}? Gli assistenti con permesso di modifica potranno cambiarlo.`;
                if (!window.confirm(warning)) return;
                void save(
                  { protectedPaths: settings.protectedPaths.filter((p) => p !== path), blockSensitive: settings.blockSensitive },
                  `${path} non è più protetto`,
                );
              }}
            >
              <X size={13} />
            </button>
          </span>
        ))}
        {adding ? (
          <form
            className="chip-form"
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
          >
            <input
              className="input mono"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="regole/ oppure file.md"
              aria-label="Percorso da proteggere"
              autoFocus
              onKeyDown={(e) => e.key === "Escape" && setAdding(false)}
            />
            <Button kind="primary" type="submit">
              Aggiungi
            </Button>
          </form>
        ) : (
          <button type="button" className="chip chip-add" onClick={() => setAdding(true)}>
            <Plus size={14} aria-hidden /> Aggiungi percorso
          </button>
        )}
      </div>
      <p className="muted small">Una cartella finisce con «/» e protegge tutto ciò che contiene.</p>
    </section>
  );
}

function SensitiveCard({ settings, save }: { settings: Settings; save: Save }) {
  const [showExceptions, setShowExceptions] = useState(false);
  const count = settings.sensitiveExceptions.length;
  return (
    <section className="card settings-card">
      <div className="card-title-row">
        <h2 className="card-title">Blocca i dati sensibili</h2>
        <Toggle
          label="Blocca i dati sensibili"
          checked={settings.blockSensitive}
          onChange={(blockSensitive) =>
            save(
              { protectedPaths: settings.protectedPaths, blockSensitive },
              blockSensitive ? "Controllo dei dati sensibili attivo" : "Controllo dei dati sensibili disattivato",
            )
          }
        />
      </div>
      <p className="muted">
        Se il repository venisse violato, non deve uscire nulla di sensibile. Se insisti, un'AI può salvarli comunque: ogni eccezione resta
        nella cronologia.
      </p>
      {!settings.blockSensitive && (
        <p className="warning-note">Il controllo è spento: gli assistenti possono salvare questi dati senza avvisarti.</p>
      )}
      <p className="tags">
        {CATEGORIES.map((c) => (
          <Tag key={c}>{c}</Tag>
        ))}
      </p>
      {count > 0 ? (
        <button type="button" className="link-button" onClick={() => setShowExceptions(true)}>
          {count} {count === 1 ? "eccezione registrata" : "eccezioni registrate"} · Vedi nella cronologia <ArrowRight size={15} aria-hidden />
        </button>
      ) : (
        <p className="muted small">Nessuna eccezione nelle ultime 100 modifiche.</p>
      )}
      <Dialog open={showExceptions} onClose={() => setShowExceptions(false)} title="Eccezioni registrate" wide>
        <ul className="timeline">
          {settings.sensitiveExceptions.map((c) => (
            <li key={c.sha}>
              <AssistantBadge name={c.client === "web" ? "Tu" : c.label} client={c.client} size={30} />
              <span>
                <span className="writer-subject">{c.subject}</span>
                <span className="writer-meta">
                  {c.client === "web" ? "Tu, dall'app" : c.label} · {dayAndTime(c.date)} · commit <span className="mono">{c.sha.slice(0, 7)}</span>
                </span>
              </span>
            </li>
          ))}
        </ul>
        <p className="muted small">Per togliere un dato da GitHub non basta cancellarlo dalla nota: resta nella cronologia del repository.</p>
      </Dialog>
    </section>
  );
}

function WhereCard({ settings }: { settings: Settings }) {
  const [renewing, setRenewing] = useState(false);
  const days = settings.tokenExpiresAt ? daysUntil(settings.tokenExpiresAt) : null;
  const tone = days === null ? "neutral" : days <= 0 ? "danger" : days <= 14 ? "warning" : "success";
  return (
    <section className="card settings-card">
      <h2 className="card-title">Dove vive la memoria</h2>
      <dl className="facts">
        <div>
          <dt>Repository</dt>
          <dd>
            <a className="mono" href={`https://github.com/${settings.repo}`} target="_blank" rel="noopener noreferrer">
              {settings.repo} · {settings.branch} <ExternalLink size={13} aria-hidden />
            </a>
          </dd>
        </div>
        <div>
          <dt>Ultima modifica</dt>
          <dd>{settings.lastChange ? `${ago(settings.lastChange.date)} · ${settings.lastChange.client === "web" ? "tu" : settings.lastChange.label}` : "nessuna"}</dd>
        </div>
        <div>
          <dt>Token di accesso</dt>
          <dd>
            {settings.tokenExpiresAt ? (
              <>
                {days !== null && days <= 0 ? "scaduto il" : "scade il"} {longDate(settings.tokenExpiresAt)}{" "}
                <Tag tone={tone}>{days !== null && days > 0 ? `tra ${days} ${days === 1 ? "giorno" : "giorni"}` : "da rinnovare"}</Tag>
              </>
            ) : (
              <span className="muted">GitHub non indica una scadenza</span>
            )}
          </dd>
        </div>
      </dl>
      <Button kind="secondary" onClick={() => setRenewing(true)}>
        Come rinnovarlo
      </Button>
      <Dialog open={renewing} onClose={() => setRenewing(false)} title="Rinnovare il token" footer={<Button kind="primary" onClick={() => setRenewing(false)}>Fatto</Button>}>
        <ol className="steps">
          <li>
            Su GitHub apri Settings → Developer settings → Fine-grained personal access tokens e rigenera il token della memoria (stesso
            repository, permesso Contents in lettura e scrittura).
          </li>
          <li>
            Nella cartella del progetto esegui <code>npx wrangler secret put GITHUB_TOKEN</code> e incolla il nuovo token.
          </li>
          <li>Ricarica questa pagina: la nuova scadenza compare qui.</li>
        </ol>
        <p className="muted small">Finché il token è valido le connessioni continuano a funzionare: non serve ricollegare gli assistenti.</p>
      </Dialog>
    </section>
  );
}
