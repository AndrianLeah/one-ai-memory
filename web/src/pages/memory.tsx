/** Memoria: the library on the left, the note in the middle, its outline and authors on the right. */

import { ArrowRight, BookOpen, Clock, ExternalLink, FileText, Inbox, Lock, Plus, Sparkles, Trash2 } from "lucide-react";
import { type MouseEvent, type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import {
  ApiError,
  type Change,
  invalidate,
  type MemoryEntry,
  type MemoryFile,
  type MemoryIndex,
  request,
  type Resource,
  type Session,
  useApi,
} from "../api.ts";
import { AssistantBadge, BadgeStack } from "../assistants.tsx";
import { useSensitiveGuard } from "../components/sensitive.tsx";
import { Button, Dialog, ErrorNote, IconButton, Loading, Segmented, toast } from "../components/ui.tsx";
import { MarkdownView, titleFromMarkdown } from "../markdown.tsx";
import { navigate, noteHref, onLinkClick } from "../router.ts";
import { ago, dayAndTime, monthOf } from "../time.ts";

const CONTEXT = "context.md";
const PROPOSALS = "proposte.md";
const LESSONS = "lezioni.md";

// ---- how files are shown in the library ------------------------------------------------

interface Shown {
  title: string;
  sub: string;
  icon: ReactNode;
  kind: string;
  group: string;
}

function show(file: MemoryEntry, proposals: number): Shown {
  const name = file.path.split("/").pop()!.replace(/\.md$/i, "");
  const updated = file.updated ? `aggiornato ${ago(file.updated)}` : file.path;
  if (file.path === CONTEXT) {
    return { title: "Chi sono e regole globali", sub: `${file.path}${file.protected ? " · protetto" : ""}`, icon: <Lock size={16} />, kind: "Profilo e regole globali", group: "Fissati" };
  }
  if (file.path === PROPOSALS) {
    return { title: "Regole proposte", sub: proposals ? file.path : "nessuna in attesa", icon: <Inbox size={16} />, kind: "Proposte", group: "Fissati" };
  }
  if (file.path === LESSONS) {
    return { title: "Lezioni imparate", sub: `${file.entries} ${file.entries === 1 ? "voce" : "voci"}`, icon: <Sparkles size={16} />, kind: "Quaderno", group: "Quaderni" };
  }
  if (file.path.startsWith("diario/")) {
    const month = monthOf(name);
    const year = name.slice(0, 4);
    const thisYear = String(new Date().getFullYear());
    return {
      title: month ? `Diario di ${month}${year !== thisYear ? ` ${year}` : ""}` : file.title ?? name,
      sub: file.path,
      icon: <Clock size={16} />,
      kind: "Diario",
      group: "Quaderni",
    };
  }
  if (file.path === "progetti/_modello.md") {
    return { title: "Modello di progetto", sub: "per le nuove note di progetto", icon: <FileText size={16} />, kind: "Modello", group: "Altre note" };
  }
  if (file.path.startsWith("progetti/") && !name.startsWith("_")) {
    const title = file.title ?? name;
    return { title, sub: updated, icon: <span className="letter">{title.slice(0, 1).toUpperCase()}</span>, kind: "Progetto", group: "Progetti" };
  }
  const folder = file.path.includes("/") ? file.path.split("/")[0]! : "";
  return {
    title: file.title ?? name,
    sub: file.updated ? updated : file.path,
    icon: <FileText size={16} />,
    kind: folder ? folder.charAt(0).toUpperCase() + folder.slice(1) : "Nota",
    group: folder && folder !== "progetti" ? folder.charAt(0).toUpperCase() + folder.slice(1) : "Altre note",
  };
}

const GROUP_ORDER = ["Fissati", "Progetti", "Quaderni"];

function groupFiles(files: MemoryEntry[], proposals: number) {
  const groups = new Map<string, Array<{ file: MemoryEntry; shown: Shown }>>();
  for (const file of files) {
    const shown = show(file, proposals);
    groups.set(shown.group, [...(groups.get(shown.group) ?? []), { file, shown }]);
  }
  const byRecent = (a: { file: MemoryEntry }, b: { file: MemoryEntry }) =>
    (b.file.updated ?? "").localeCompare(a.file.updated ?? "") || a.file.path.localeCompare(b.file.path);
  groups.get("Fissati")?.sort((a, b) => (a.file.path === CONTEXT ? -1 : b.file.path === CONTEXT ? 1 : 0));
  groups.get("Progetti")?.sort(byRecent);
  groups.get("Quaderni")?.sort((a, b) => (a.file.path === LESSONS ? -1 : b.file.path === LESSONS ? 1 : b.file.path.localeCompare(a.file.path)));
  const names = [...groups.keys()].sort((a, b) => {
    const ia = GROUP_ORDER.indexOf(a);
    const ib = GROUP_ORDER.indexOf(b);
    if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    if (a === "Altre note") return 1;
    if (b === "Altre note") return -1;
    return a.localeCompare(b);
  });
  return names.map((name) => ({ name, items: groups.get(name)! }));
}

// ---- page ------------------------------------------------------------------------------

/** A note created from the library opens straight in the editor. */
let editOnOpen: string | null = null;

export function MemoryPage({ path, index }: { path: string | null; index: Resource<MemoryIndex> }) {
  const files = index.data?.files;

  useEffect(() => {
    if (path || !files) return;
    const first = files.find((f) => f.path === CONTEXT) ?? files[0];
    if (first) navigate(noteHref(first.path), { replace: true });
  }, [path, files]);

  return (
    <div className="memory-layout">
      <Library index={index} current={path} />
      {path ? (
        <Note key={path} path={path} entry={files?.find((f) => f.path === path)} proposals={index.data?.proposals ?? 0} />
      ) : index.error ? (
        <section className="card note-card">
          <ErrorNote error={index.error} onRetry={index.reload} />
        </section>
      ) : files && files.length === 0 ? (
        <section className="card note-card empty-note">
          <h1>La memoria è vuota</h1>
          <p>Crea la prima nota con il pulsante + della libreria, oppure lascia che sia un assistente a scriverla.</p>
        </section>
      ) : (
        <section className="card note-card">
          <Loading />
        </section>
      )}
    </div>
  );
}

function Library({ index, current }: { index: Resource<MemoryIndex>; current: string | null }) {
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState(false);
  const groups = useMemo(() => groupFiles(index.data?.files ?? [], index.data?.proposals ?? 0), [index.data]);
  const lastChange = index.data?.files.reduce<string | null>((max, f) => (f.updated && (!max || f.updated > max) ? f.updated : max), null);
  const count = index.data?.files.length ?? 0;
  const currentEntry = index.data?.files.find((f) => f.path === current);

  return (
    <aside className={`card library${open ? " open" : ""}`} aria-label="Libreria">
      <div className="library-head">
        <h2>Libreria</h2>
        <IconButton label="Nuova nota" className="soft" onClick={() => setCreating(true)}>
          <Plus size={18} />
        </IconButton>
      </div>
      <button type="button" className="library-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <BookOpen size={16} aria-hidden />
        <span>{currentEntry ? show(currentEntry, index.data?.proposals ?? 0).title : "Tutte le note"}</span>
        <span className="muted">{count} note</span>
      </button>
      <nav className="library-groups" onClick={() => setOpen(false)}>
        {index.loading && !index.data && <Loading />}
        {groups.map((group) => (
          <div key={group.name} className="library-group">
            <h3 className="eyebrow">{group.name}</h3>
            <ul>
              {group.items.map(({ file, shown }) => (
                <li key={file.path}>
                  <a
                    href={noteHref(file.path)}
                    onClick={onLinkClick}
                    className={`library-item${file.path === current ? " active" : ""}`}
                    aria-current={file.path === current ? "page" : undefined}
                  >
                    <span className="library-icon" aria-hidden>
                      {shown.icon}
                    </span>
                    <span className="library-text">
                      <span className="library-title">{shown.title}</span>
                      <span className="library-sub">{shown.sub}</span>
                    </span>
                    {file.path === PROPOSALS && (index.data?.proposals ?? 0) > 0 && (
                      <span className="pill-accent">{index.data!.proposals} {index.data!.proposals === 1 ? "nuova" : "nuove"}</span>
                    )}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      {index.data && (
        <p className="library-foot">
          <span className="dot-ok" aria-hidden /> {count} {count === 1 ? "nota" : "note"}
          {lastChange && <> · aggiornata {ago(lastChange)}</>}
        </p>
      )}
      <NewNoteDialog open={creating} onClose={() => setCreating(false)} files={index.data?.files ?? []} />
    </aside>
  );
}

// ---- one note -------------------------------------------------------------------------------

function Note({ path, entry, proposals }: { path: string; entry: MemoryEntry | undefined; proposals: number }) {
  const file = useApi<MemoryFile>(`/api/file?path=${encodeURIComponent(path)}`);
  const history = useApi<{ commits: Change[] }>(`/api/history?path=${encodeURIComponent(path)}&limit=30`);
  const session = useApi<Session>("/api/session");
  const [editing, setEditing] = useState(() => editOnOpen === path);
  const [historyOpen, setHistoryOpen] = useState(false);
  const article = useRef<HTMLDivElement>(null);
  const outline = useOutline(article, file.data?.content);

  useEffect(() => {
    if (editOnOpen === path) editOnOpen = null;
  }, [path]);

  const shown = entry ? show(entry, proposals) : null;
  const title = (file.data && titleFromMarkdown(file.data.content)) ?? shown?.title ?? path;
  useEffect(() => {
    document.title = `${title} · One AI Memory`;
  }, [title]);

  const commits = history.data?.commits ?? [];
  const authors = useMemo(() => {
    const seen = new Map<string, { name: string; client?: string }>();
    for (const c of commits) {
      const key = c.client === "web" ? "web" : c.label;
      if (!seen.has(key)) seen.set(key, { name: c.client === "web" ? "Tu" : c.label, client: c.client });
    }
    return [...seen.values()];
  }, [commits]);
  const updated = entry?.updated ?? commits[0]?.date ?? null;
  const notFound = file.error instanceof ApiError && file.error.status === 404;

  return (
    <>
      <article className="card note-card" aria-labelledby="note-title">
        <div className="note-toolbar">
          <nav className="crumbs" aria-label="Percorso">
            {shown && shown.group !== "Fissati" && <span>{shown.group}</span>}
            {shown && shown.group !== "Fissati" && <span aria-hidden>›</span>}
            <span className="crumb-current">{title}</span>
          </nav>
          <div className="note-actions">
            {authors.length > 0 && (
              <span className="authors">
                <BadgeStack people={authors.slice(0, 4)} size={28} />
                <span className="muted">
                  {authors.length} {authors.length === 1 ? "autore" : "autori"}
                </span>
              </span>
            )}
            <Button kind="ghost" onClick={() => setHistoryOpen(true)} disabled={!commits.length}>
              Cronologia
            </Button>
            {!editing && (
              <Button kind="secondary" onClick={() => setEditing(true)} disabled={!file.data}>
                Modifica
              </Button>
            )}
          </div>
        </div>

        {notFound ? (
          <div className="empty-note">
            <h1>Questa nota non esiste</h1>
            <p>Forse è stata spostata o eliminata da un assistente.</p>
            <Button kind="secondary" onClick={() => navigate("/")}>
              Torna alla memoria
            </Button>
          </div>
        ) : file.error ? (
          <ErrorNote error={file.error} onRetry={file.reload} />
        ) : !file.data ? (
          <Loading />
        ) : editing ? (
          <Editor file={file.data} onDone={() => setEditing(false)} />
        ) : (
          <div className="note-body">
            <p className="eyebrow eyebrow-accent">
              {shown?.kind ?? "Nota"}
              {file.data.protected && " · protetta"}
              {updated && ` · aggiornata ${ago(updated)}`}
            </p>
            <div className="prose" ref={article} id="note-title">
              <MarkdownView content={file.data.content} />
            </div>
          </div>
        )}
      </article>

      <aside className="note-aside" aria-label="Dettagli della nota">
        {outline.items.length > 0 && !editing && (
          <section className="card side-card">
            <h2 className="eyebrow">In questa nota</h2>
            <ul className="outline">
              {outline.items.map((item) => (
                <li key={item.id}>
                  <a href={`#${item.id}`} className={item.id === outline.active ? "active" : ""} onClick={(e) => outline.jump(e, item.id)}>
                    {item.text}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
        {commits.length > 0 && (
          <section className="card side-card">
            <h2 className="eyebrow">Chi ha scritto</h2>
            <ul className="writers">
              {commits.slice(0, 3).map((c) => (
                <li key={c.sha}>
                  <AssistantBadge name={c.client === "web" ? "Tu" : c.label} client={c.client} size={32} />
                  <span>
                    <span className="writer-subject">{c.subject}</span>
                    <span className="writer-meta">
                      {c.client === "web" ? "Tu" : c.label} · {ago(c.date)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <button type="button" className="link-button" onClick={() => setHistoryOpen(true)}>
              Tutta la cronologia <ArrowRight size={15} aria-hidden />
            </button>
          </section>
        )}
        {file.data && session.data && (
          <section className="card side-card side-card-accent">
            <h2 className="eyebrow eyebrow-accent">Il file</h2>
            <p className="mono file-path">{path}</p>
            <p className="muted small">
              {formatBytes(new TextEncoder().encode(file.data.content).byteLength)}
              {file.data.protected ? " · gli assistenti possono solo proporre modifiche" : " · gli assistenti possono aggiornarlo"}
            </p>
            <a
              className="link-button"
              href={`https://github.com/${session.data.repo}/blob/${encodeURIComponent(session.data.branch)}/${path.split("/").map(encodeURIComponent).join("/")}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Apri su GitHub <ExternalLink size={14} aria-hidden />
            </a>
          </section>
        )}
      </aside>

      <HistoryDialog open={historyOpen} onClose={() => setHistoryOpen(false)} commits={commits} title={title} />
    </>
  );
}

function formatBytes(bytes: number): string {
  return bytes < 1024 ? `${bytes} byte` : `${(bytes / 1024).toFixed(1).replace(".", ",")} KB`;
}

/** The note's sections (its ## headings), and which one is being read. */
function useOutline(article: RefObject<HTMLDivElement | null>, content: string | undefined) {
  const [items, setItems] = useState<Array<{ id: string; text: string }>>([]);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const root = article.current;
    if (!root) {
      setItems([]);
      return;
    }
    const headings = [...root.querySelectorAll<HTMLHeadingElement>("h2[id]")];
    setItems(headings.map((h) => ({ id: h.id, text: h.textContent ?? "" })));
    setActive(headings[0]?.id ?? null);
    const onScroll = () => {
      let current = headings[0]?.id ?? null;
      for (const heading of headings) if (heading.getBoundingClientRect().top < 140) current = heading.id;
      setActive(current);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [article, content]);

  const jump = (event: MouseEvent, id: string) => {
    event.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setActive(id);
  };
  return { items, active, jump };
}

// ---- editing --------------------------------------------------------------------------------

function Editor({ file, onDone }: { file: MemoryFile; onDone: () => void }) {
  const [content, setContent] = useState(file.content);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const guard = useSensitiveGuard();
  const changed = content !== file.content;

  const refresh = () => invalidate("/api/memory", `/api/file?path=${encodeURIComponent(file.path)}`, "/api/history", "/api/proposals", "/api/settings");

  const save = async () => {
    if (!changed) return onDone();
    setSaving(true);
    setError(null);
    try {
      const saved = await guard.run((allowSensitive) =>
        request("PUT", "/api/file", { path: file.path, content, version: file.version, reason: reason.trim(), allowSensitive }),
      );
      if (saved) {
        toast("Nota salvata", "success");
        refresh();
        onDone();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    try {
      await request("DELETE", `/api/file?path=${encodeURIComponent(file.path)}&version=${file.version}`);
      toast("Nota eliminata: resta recuperabile dalla cronologia di GitHub");
      refresh();
      navigate("/");
    } catch (e) {
      setError((e as Error).message);
      setDeleting(false);
    } finally {
      setSaving(false);
    }
  };

  const cancel = () => {
    if (changed && !window.confirm("Scartare le modifiche non salvate?")) return;
    onDone();
  };

  return (
    <form
      className="editor"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
          e.preventDefault();
          void save();
        }
      }}
    >
      {file.protected && (
        <p className="editor-note">
          <Lock size={15} aria-hidden /> File protetto: solo tu puoi modificarlo, gli assistenti possono solo proporre modifiche.
        </p>
      )}
      <textarea
        className="editor-text"
        value={content}
        onChange={(e) => setContent(e.target.value)}
        spellCheck
        aria-label={`Contenuto di ${file.path}`}
        autoFocus
      />
      <div className="editor-bar">
        <input
          className="input"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Cosa hai cambiato? (facoltativo, finisce nella cronologia)"
          aria-label="Motivo della modifica"
          maxLength={100}
        />
        <div className="editor-buttons">
          <IconButton label="Elimina la nota" className="danger" onClick={() => setDeleting(true)}>
            <Trash2 size={17} />
          </IconButton>
          <Button kind="ghost" onClick={cancel}>
            Annulla
          </Button>
          <Button kind="primary" type="submit" busy={saving}>
            Salva
          </Button>
        </div>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {guard.dialog}
      <Dialog
        open={deleting}
        onClose={() => setDeleting(false)}
        title="Eliminare questa nota?"
        footer={
          <>
            <Button kind="ghost" onClick={() => setDeleting(false)}>
              Annulla
            </Button>
            <Button kind="danger" busy={saving} onClick={remove}>
              Elimina
            </Button>
          </>
        }
      >
        <p>
          <span className="mono">{file.path}</span> sparirà dalla memoria di tutti gli assistenti. Resta recuperabile dalla cronologia del
          repository su GitHub.
        </p>
      </Dialog>
    </form>
  );
}

function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

type Place = "progetti" | "diario" | "root";

function NewNoteDialog({ open, onClose, files }: { open: boolean; onClose: () => void; files: MemoryEntry[] }) {
  const [place, setPlace] = useState<Place>("progetti");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const month = new Date().toISOString().slice(0, 7);

  useEffect(() => {
    if (open) {
      setName("");
      setError(null);
    }
  }, [open]);

  const path = place === "diario" ? `diario/${month}.md` : name.trim() ? `${place === "progetti" ? "progetti/" : ""}${slugify(name)}.md` : "";
  const exists = files.some((f) => f.path === path);

  const create = async () => {
    if (!path || exists) return;
    setBusy(true);
    setError(null);
    try {
      let content = place === "diario" ? `# Diario di ${monthOf(month)} ${month.slice(0, 4)}\n\n` : `# ${name.trim()}\n\n`;
      if (place === "progetti" && files.some((f) => f.path === "progetti/_modello.md")) {
        const template = await request<MemoryFile>("GET", `/api/file?path=${encodeURIComponent("progetti/_modello.md")}`);
        content = /^#\s+.*$/m.test(template.content) ? template.content.replace(/^#\s+.*$/m, `# ${name.trim()}`) : `# ${name.trim()}\n\n${template.content}`;
      }
      await request("PUT", "/api/file", { path, content, reason: `Crea ${path}` });
      invalidate("/api/memory");
      editOnOpen = path;
      onClose();
      navigate(noteHref(path));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Nuova nota"
      footer={
        <>
          <Button kind="ghost" onClick={onClose}>
            Annulla
          </Button>
          <Button kind="primary" busy={busy} disabled={!path || exists} onClick={create}>
            Crea e modifica
          </Button>
        </>
      }
    >
      <form
        className="form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <Segmented<Place>
          label="Tipo di nota"
          value={place}
          onChange={setPlace}
          options={[
            { value: "progetti", label: "Progetto" },
            { value: "diario", label: "Diario del mese" },
            { value: "root", label: "Altra nota" },
          ]}
        />
        {place !== "diario" && (
          <label className="field">
            <span>Nome</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={place === "progetti" ? "String Tuner" : "Idee"} autoFocus />
          </label>
        )}
        {path && (
          <p className="muted small">
            Verrà creata come <span className="mono">{path}</span>
            {exists && " · esiste già: aprila dalla libreria"}
          </p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}

function HistoryDialog({ open, onClose, commits, title }: { open: boolean; onClose: () => void; commits: Change[]; title: string }) {
  return (
    <Dialog open={open} onClose={onClose} title={`Cronologia di ${title}`} wide>
      <ul className="timeline">
        {commits.map((c) => (
          <li key={c.sha}>
            <AssistantBadge name={c.client === "web" ? "Tu" : c.label} client={c.client} size={30} />
            <span>
              <span className="writer-subject">{c.subject}</span>
              <span className="writer-meta">
                {c.client === "web" ? "Tu, dall'app" : c.client ? `${c.label} · ${c.client}` : c.label} · {dayAndTime(c.date)}
                {c.sensitive && <span className="tag tag-warning">dati sensibili</span>}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
