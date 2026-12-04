/** Memory: the library on the left, the note in the middle, its outline and authors on the right. */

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
import { ChangeRow } from "../components/changes.tsx";
import { useSensitiveGuard } from "../components/sensitive.tsx";
import { Button, Dialog, ErrorNote, IconButton, Loading, Segmented, toast, withNodes } from "../components/ui.tsx";
import { getLang, type MessageKey, t, tn, useLang, useT } from "../i18n/index.ts";
import { MarkdownView, type NoteEdit, NoteEditContext, titleFromMarkdown } from "../markdown.tsx";
import { navigate, noteHref, onLinkClick } from "../router.ts";
import { ago, dayAndTime, monthOf, shortDate } from "../time.ts";

// ---- the memory's own files, in Italian or English (as in src/templates.ts) ---------------

type MemoryLang = Session["memoryLang"];

const CONTEXT = "context.md";

const LAYOUTS: Record<MemoryLang, { lessons: string; projects: string; journal: string; projectTemplate: string; journalHeading: (month: string) => string }> = {
  it: {
    lessons: "lezioni.md",
    projects: "progetti/",
    journal: "diario/",
    projectTemplate: "progetti/_modello.md",
    journalHeading: (month) => `# Diario di ${month}`,
  },
  en: {
    lessons: "lessons.md",
    projects: "projects/",
    journal: "journal/",
    projectTemplate: "projects/_template.md",
    journalHeading: (month) => `# Journal, ${month}`,
  },
};

const ALL_LAYOUTS = Object.values(LAYOUTS);
const isLessons = (path: string) => ALL_LAYOUTS.some((layout) => layout.lessons === path);
const isTemplate = (path: string) => ALL_LAYOUTS.some((layout) => layout.projectTemplate === path);
const inProjects = (path: string) => ALL_LAYOUTS.some((layout) => path.startsWith(layout.projects));
const inJournal = (path: string) => ALL_LAYOUTS.some((layout) => path.startsWith(layout.journal));
const PROJECT_FOLDERS = new Set(ALL_LAYOUTS.map((layout) => layout.projects.slice(0, -1)));

// ---- how files are shown in the library ------------------------------------------------

/** Library groups: the fixed ones, then one per other folder ("folder:ricette"). */
type Group = "pinned" | "projects" | "notebooks" | "other" | `folder:${string}`;

const GROUP_ORDER: Group[] = ["pinned", "projects", "notebooks"];

const GROUP_NAMES: Record<"pinned" | "projects" | "notebooks" | "other", MessageKey> = {
  pinned: "app.memory.group.pinned",
  projects: "app.memory.group.projects",
  notebooks: "app.memory.group.notebooks",
  other: "app.memory.group.other",
};

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function groupName(group: Group): string {
  return group.startsWith("folder:") ? capitalize(group.slice("folder:".length)) : t(GROUP_NAMES[group as keyof typeof GROUP_NAMES]);
}

interface Shown {
  title: string;
  sub: string;
  icon: ReactNode;
  kind: string;
  group: Group;
}

function show(file: MemoryEntry, proposals: number, proposalsFile: string): Shown {
  const name = file.path.split("/").pop()!.replace(/\.md$/i, "");
  const updated = file.updated ? t("app.memory.updated", { when: ago(file.updated) }) : file.path;
  if (file.path === CONTEXT) {
    return {
      title: t("app.memory.context.title"),
      sub: file.protected ? t("app.memory.context.protected", { path: file.path }) : file.path,
      icon: <Lock size={16} />,
      kind: t("app.memory.context.kind"),
      group: "pinned",
    };
  }
  if (file.path === proposalsFile) {
    return {
      title: t("app.memory.proposals.title"),
      sub: proposals ? file.path : t("app.memory.proposals.none"),
      icon: <Inbox size={16} />,
      kind: t("app.memory.proposals.kind"),
      group: "pinned",
    };
  }
  if (isLessons(file.path)) {
    return {
      title: t("app.memory.lessons.title"),
      sub: tn("app.memory.lessons.entries", file.entries),
      icon: <Sparkles size={16} />,
      kind: t("app.memory.notebook"),
      group: "notebooks",
    };
  }
  if (inJournal(file.path)) {
    const month = monthOf(name);
    const year = name.slice(0, 4);
    const thisYear = String(new Date().getFullYear());
    return {
      title: month ? t("app.memory.journal.title", { month: year !== thisYear ? `${month} ${year}` : month }) : (file.title ?? name),
      sub: file.path,
      icon: <Clock size={16} />,
      kind: t("app.memory.journal.kind"),
      group: "notebooks",
    };
  }
  if (isTemplate(file.path)) {
    return {
      title: t("app.memory.template.title"),
      sub: t("app.memory.template.sub"),
      icon: <FileText size={16} />,
      kind: t("app.memory.template.kind"),
      group: "other",
    };
  }
  if (inProjects(file.path) && !name.startsWith("_")) {
    const title = file.title ?? name;
    return { title, sub: file.status ?? updated, icon: <span className="letter">{initials(title)}</span>, kind: t("app.memory.project"), group: "projects" };
  }
  const folder = file.path.includes("/") ? file.path.split("/")[0]! : "";
  return {
    title: file.title ?? name,
    sub: file.updated ? updated : file.path,
    icon: <FileText size={16} />,
    kind: folder ? capitalize(folder) : t("app.memory.note"),
    group: folder && !PROJECT_FOLDERS.has(folder) ? `folder:${folder}` : "other",
  };
}

/** Two letters tell projects apart where one ("O" for onpage-ui, One AI Memory…) did not. */
function initials(title: string): string {
  const words = title.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return (words.length > 1 ? words[0]![0]! + words[1]![0]! : (words[0] ?? "?").slice(0, 2)).toUpperCase();
}

function groupFiles(files: MemoryEntry[], proposals: number, proposalsFile: string) {
  const groups = new Map<Group, Array<{ file: MemoryEntry; shown: Shown }>>();
  for (const file of files) {
    const shown = show(file, proposals, proposalsFile);
    groups.set(shown.group, [...(groups.get(shown.group) ?? []), { file, shown }]);
  }
  const byRecent = (a: { file: MemoryEntry }, b: { file: MemoryEntry }) =>
    (b.file.updated ?? "").localeCompare(a.file.updated ?? "") || a.file.path.localeCompare(b.file.path);
  groups.get("pinned")?.sort((a, b) => (a.file.path === CONTEXT ? -1 : b.file.path === CONTEXT ? 1 : 0));
  groups.get("projects")?.sort(byRecent);
  groups.get("notebooks")?.sort((a, b) => (isLessons(a.file.path) ? -1 : isLessons(b.file.path) ? 1 : b.file.path.localeCompare(a.file.path)));
  const ids = [...groups.keys()].sort((a, b) => {
    const ia = GROUP_ORDER.indexOf(a);
    const ib = GROUP_ORDER.indexOf(b);
    if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    if (a === "other") return 1;
    if (b === "other") return -1;
    return a.localeCompare(b);
  });
  return ids.map((id) => ({ id, name: groupName(id), items: groups.get(id)! }));
}

// ---- page ------------------------------------------------------------------------------

/** A note created from the library opens straight in the editor. */
let editOnOpen: string | null = null;

export function MemoryPage({ path, index }: { path: string | null; index: Resource<MemoryIndex> }) {
  const t = useT();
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
        <Note
          key={path}
          path={path}
          entry={files?.find((f) => f.path === path)}
          files={files ?? []}
          proposals={index.data?.proposals ?? 0}
          proposalsFile={index.data?.proposalsFile ?? ""}
        />
      ) : index.error ? (
        <section className="card note-card">
          <ErrorNote error={index.error} onRetry={index.reload} />
        </section>
      ) : files && files.length === 0 ? (
        <section className="card note-card empty-note">
          <h1>{t("app.memory.empty.title")}</h1>
          <p>{t("app.memory.empty.text")}</p>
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
  const t = useT();
  const lang = useLang();
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState(false);
  const proposals = index.data?.proposals ?? 0;
  const proposalsFile = index.data?.proposalsFile ?? "";
  // Titles and group names are in the interface language: computed again when it changes.
  const groups = useMemo(() => groupFiles(index.data?.files ?? [], proposals, proposalsFile), [index.data, proposals, proposalsFile, lang]);
  const lastChange = index.data?.files.reduce<string | null>((max, f) => (f.updated && (!max || f.updated > max) ? f.updated : max), null);
  const count = index.data?.files.length ?? 0;
  const currentEntry = index.data?.files.find((f) => f.path === current);

  return (
    <aside className={`card library${open ? " open" : ""}`} aria-label={t("app.library.title")}>
      <div className="library-head">
        <h2>{t("app.library.title")}</h2>
        <IconButton label={t("app.library.newNote")} className="soft" onClick={() => setCreating(true)}>
          <Plus size={18} />
        </IconButton>
      </div>
      <button type="button" className="library-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <BookOpen size={16} aria-hidden />
        <span>{currentEntry ? show(currentEntry, proposals, proposalsFile).title : t("app.library.allNotes")}</span>
        <span className="muted">{tn("app.library.notes", count)}</span>
      </button>
      <nav className="library-groups" onClick={() => setOpen(false)}>
        {index.loading && !index.data && <Loading />}
        {groups.map((group) => (
          <div key={group.id} className="library-group">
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
                    {file.path === proposalsFile && proposals > 0 && <span className="pill-accent">{tn("app.library.newProposals", proposals)}</span>}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      {index.data && (
        <p className="library-foot">
          <span className="dot-ok" aria-hidden /> {tn("app.library.notes", count)}
          {lastChange && <> · {t("app.library.updated", { when: ago(lastChange) })}</>}
        </p>
      )}
      <NewNoteDialog open={creating} onClose={() => setCreating(false)} files={index.data?.files ?? []} proposalsFile={proposalsFile} />
    </aside>
  );
}

// ---- one note -------------------------------------------------------------------------------

function Note({
  path,
  entry,
  files,
  proposals,
  proposalsFile,
}: {
  path: string;
  entry: MemoryEntry | undefined;
  files: MemoryEntry[];
  proposals: number;
  proposalsFile: string;
}) {
  const t = useT();
  const file = useApi<MemoryFile>(`/api/file?path=${encodeURIComponent(path)}`);
  const history = useApi<{ commits: Change[] }>(`/api/history?path=${encodeURIComponent(path)}&limit=30`);
  const session = useApi<Session>("/api/session");
  const [editing, setEditing] = useState(() => editOnOpen === path);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [moving, setMoving] = useState(false);
  const lines = useLineEdits(editing ? undefined : file.data);
  const article = useRef<HTMLDivElement>(null);
  const outline = useOutline(article, file.data?.content);

  useEffect(() => {
    if (editOnOpen === path) editOnOpen = null;
  }, [path]);

  const shown = entry ? show(entry, proposals, proposalsFile) : null;
  const title = (file.data && titleFromMarkdown(file.data.content)) ?? shown?.title ?? path;
  useEffect(() => {
    document.title = `${title} · One AI Memory`;
  }, [title]);

  const commits = history.data?.commits ?? [];
  const you = t("app.you");
  const authors = useMemo(() => {
    const seen = new Map<string, { name: string; client?: string }>();
    for (const c of commits) {
      const key = c.client === "web" ? "web" : c.label;
      if (!seen.has(key)) seen.set(key, { name: c.client === "web" ? you : c.label, client: c.client });
    }
    return [...seen.values()];
  }, [commits, you]);
  const updated = entry?.updated ?? commits[0]?.date ?? null;
  const notFound = file.error instanceof ApiError && file.error.status === 404;

  return (
    <>
      <article className="card note-card" aria-labelledby="note-title">
        <div className="note-toolbar">
          <nav className="crumbs" aria-label={t("app.note.breadcrumb")}>
            {shown && shown.group !== "pinned" && <span>{groupName(shown.group)}</span>}
            {shown && shown.group !== "pinned" && <span aria-hidden>›</span>}
            <span className="crumb-current">{title}</span>
          </nav>
          <div className="note-actions">
            {authors.length > 0 && (
              <span className="authors">
                <BadgeStack people={authors.slice(0, 4)} size={28} />
                <span className="muted">{tn("app.note.authors", authors.length)}</span>
              </span>
            )}
            <Button kind="ghost" onClick={() => setHistoryOpen(true)} disabled={!commits.length}>
              {t("app.note.history")}
            </Button>
            {!editing && path !== CONTEXT && path !== proposalsFile && (
              <Button kind="ghost" onClick={() => setMoving(true)} disabled={!file.data}>
                {t("app.note.move")}
              </Button>
            )}
            {!editing && (
              <Button kind="secondary" onClick={() => setEditing(true)} disabled={!file.data}>
                {t("app.common.edit")}
              </Button>
            )}
          </div>
        </div>

        {notFound ? (
          <div className="empty-note">
            <h1>{t("app.note.notFound.title")}</h1>
            <p>{t("app.note.notFound.text")}</p>
            <Button kind="secondary" onClick={() => navigate("/")}>
              {t("app.note.notFound.back")}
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
              {[shown?.kind ?? t("app.memory.note"), file.data.protected && t("app.note.protected"), updated && t("app.note.updated", { when: ago(updated) })]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <div className="prose" ref={article} id="note-title">
              {isLessons(path) || inJournal(path) ? (
                <Notebook content={file.data.content} />
              ) : (
                <NoteEditContext.Provider value={lines.value}>
                  <MarkdownView key={file.data.version} content={file.data.content} />
                </NoteEditContext.Provider>
              )}
            </div>
            {lines.dialog}
          </div>
        )}
      </article>

      <aside className="note-aside" aria-label={t("app.note.details")}>
        {outline.items.length > 0 && !editing && (
          <section className="card side-card">
            <h2 className="eyebrow">{t("app.note.outline")}</h2>
            <ul className="outline">
              {outline.items
                .filter((item) => !item.parent || item.parent === outline.section)
                .map((item) => (
                  <li key={item.id} className={item.parent ? "outline-sub" : undefined}>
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
            <h2 className="eyebrow">{t("app.note.writers")}</h2>
            <ul className="writers">
              {commits.slice(0, 3).map((c) => (
                <li key={c.sha}>
                  <AssistantBadge name={c.client === "web" ? you : c.label} client={c.client} size={32} />
                  <span>
                    <span className="writer-subject">{c.subject}</span>
                    <span className="writer-meta">
                      {c.client === "web" ? you : c.label} · {ago(c.date)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <button type="button" className="link-button" onClick={() => setHistoryOpen(true)}>
              {t("app.note.fullHistory")} <ArrowRight size={15} aria-hidden />
            </button>
          </section>
        )}
        {file.data && session.data && (
          <section className="card side-card side-card-accent">
            <h2 className="eyebrow eyebrow-accent">{t("app.note.file")}</h2>
            <p className="mono file-path">{path}</p>
            <p className="muted small">
              {formatBytes(new TextEncoder().encode(file.data.content).byteLength)} ·{" "}
              {file.data.protected ? t("app.note.fileProtected") : t("app.note.fileOpen")}
            </p>
            <a
              className="link-button"
              href={`https://github.com/${session.data.repo}/blob/${encodeURIComponent(session.data.branch)}/${path.split("/").map(encodeURIComponent).join("/")}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("app.note.openOnGitHub")} <ExternalLink size={14} aria-hidden />
            </a>
          </section>
        )}
      </aside>

      <HistoryDialog open={historyOpen} onClose={() => setHistoryOpen(false)} commits={commits} title={title} file={file.data} />
      {file.data && <MoveDialog open={moving} onClose={() => setMoving(false)} file={file.data} files={files} />}
    </>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return tn("app.note.bytes", bytes);
  const kilobytes = new Intl.NumberFormat(getLang(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(bytes / 1024);
  return t("app.note.kilobytes", { size: kilobytes });
}

interface OutlineItem {
  id: string;
  text: string;
  /** The ## a ### belongs to; null for a ##. */
  parent: string | null;
}

/**
 * The note's sections (## headings, and the ### inside them), and which one is being read.
 * A ### before any ## is left out: a notebook made only of ### entries has no outline.
 */
function useOutline(article: RefObject<HTMLDivElement | null>, content: string | undefined) {
  const [items, setItems] = useState<OutlineItem[]>([]);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const root = article.current;
    if (!root) {
      setItems([]);
      return;
    }
    let parent: string | null = null;
    const found: OutlineItem[] = [];
    const headings: HTMLHeadingElement[] = [];
    for (const h of root.querySelectorAll<HTMLHeadingElement>("h2[id], h3[id]")) {
      if (h.tagName === "H2") parent = h.id;
      else if (!parent) continue;
      found.push({ id: h.id, text: h.textContent ?? "", parent: h.tagName === "H2" ? null : parent });
      headings.push(h);
    }
    setItems(found);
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
  // The ## being read: its ### show under it.
  const current = items.find((item) => item.id === active);
  const section = current ? (current.parent ?? current.id) : null;
  return { items, active, section, jump };
}

// ---- notebooks: lessons and journals as a list of entries, newest first --------------------

interface Entry {
  line: number;
  title: string;
  date: string | null;
  author: string | null;
  body: string;
}

/** "### npm fails · 2026-12-03 · Claude" (a title, then the date memory_append writes); older entries have no title. */
function parseNotebook(content: string): { preamble: string; entries: Entry[] } {
  const lines = content.split("\n");
  const starts = lines.flatMap((line, i) => (/^###\s/.test(line) ? [i] : []));
  const entries = starts.map((start, k) => {
    const end = starts[k + 1] ?? lines.length;
    const parts = lines[start]!.replace(/^###\s+/, "").split(" · ").map((p) => p.trim());
    const at = parts.findIndex((p) => /^\d{4}-\d{2}-\d{2}$/.test(p));
    const body = lines.slice(start + 1, end).join("\n").trim();
    const named = at > 0 ? parts.slice(0, at).join(" · ") : at < 0 ? parts.join(" · ") : "";
    const firstLine = body.split("\n").find((l) => l.trim()) ?? "";
    const fallback = firstLine.replace(/^\s*(?:[-*+]|\d+\.)\s+/, "").replace(/^\**(?:problem|problema)\**\s*:\s*/i, "").replace(/[*_`]/g, "");
    const title = named || (fallback.length > 90 ? `${fallback.slice(0, 89)}…` : fallback) || "…";
    return { line: start, title, date: at >= 0 ? parts[at]! : null, author: at >= 0 ? parts.slice(at + 1).join(" · ") || null : null, body };
  });
  return { preamble: lines.slice(0, starts[0] ?? lines.length).join("\n"), entries: entries.reverse() };
}

const folded = (text: string) => text.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase();

function Notebook({ content }: { content: string }) {
  const t = useT();
  const { preamble, entries } = useMemo(() => parseNotebook(content), [content]);
  const [filter, setFilter] = useState("");
  const words = folded(filter).split(/\s+/).filter(Boolean);
  const shown = words.length ? entries.filter((e) => words.every((w) => folded(`${e.title} ${e.body}`).includes(w))) : entries;
  return (
    <>
      <MarkdownView content={preamble} />
      {entries.length >= 5 && (
        <input className="input notebook-filter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t("app.notebook.filter")} aria-label={t("app.notebook.filter")} />
      )}
      <div className="notebook-entries">
        {shown.map((entry, i) => (
          <details key={entry.line} className="notebook-entry" open={words.length > 0 || i === 0}>
            <summary>
              <span className="notebook-title">{entry.title}</span>
              {(entry.date || entry.author) && (
                <span className="notebook-meta">{[entry.date && shortDate(`${entry.date}T12:00:00`), entry.author].filter(Boolean).join(" · ")}</span>
              )}
            </summary>
            <div className="notebook-body">
              <MarkdownView content={entry.body} />
            </div>
          </details>
        ))}
        {words.length > 0 && shown.length === 0 && <p className="muted">{t("app.notebook.none")}</p>}
      </div>
    </>
  );
}

// ---- editing one line from the page: rules and next steps ----------------------------------

/** A list item's text as written: its first line without the marker, and the lines that go on from it. */
function itemText(content: string, line: number): string {
  const lines = content.split("\n");
  const parts = [(lines[line] ?? "").replace(/^\s*(?:[-*+]|\d+\.)\s+/, "")];
  for (let i = line + 1; i < lines.length && lines[i]!.trim() && !/^\s*(?:#{1,6}\s|(?:[-*+]|\d+\.)\s)/.test(lines[i]!); i++) parts.push(lines[i]!.trim());
  return parts.join(" ").trim();
}

const SCOPE = /\b(Quando(?: si applica)?|Perch[eé]|When|Why)\s*:\s*/giu;

/** "Use pnpm. When: building. Why: the lockfile." → the rule, when it applies, why. */
function splitRule(text: string): { rule: string; when: string; why: string } {
  const parts = [...text.matchAll(SCOPE)];
  if (!parts.length) return { rule: text, when: "", why: "" };
  const found = { rule: text.slice(0, parts[0]!.index).trim(), when: "", why: "" };
  parts.forEach((part, k) => {
    const end = k + 1 < parts.length ? parts[k + 1]!.index! : text.length;
    const value = text.slice(part.index! + part[0].length, end).trim().replace(/[.;,]$/, "");
    if (/^(quando|when)/i.test(part[1]!)) found.when ||= value;
    else found.why ||= value;
  });
  return found;
}

/** What the note's page can change line by line, while the whole file isn't open in the editor. */
function useLineEdits(file: MemoryFile | undefined): { value: NoteEdit | null; dialog: ReactNode } {
  const [editing, setEditing] = useState<string | null>(null);
  const guard = useSensitiveGuard();
  const path = file?.path;
  useEffect(() => setEditing(null), [path]);
  if (!file) return { value: null, dialog: guard.dialog };
  const refresh = () => invalidate("/api/memory", `/api/file?path=${encodeURIComponent(file.path)}`, "/api/history");
  return {
    dialog: guard.dialog,
    value: {
      editing,
      setEditing,
      toggleTask: (line, done) => {
        request("POST", "/api/line", { path: file.path, version: file.version, op: "tick", line, done }).then(refresh, (e: Error) => {
          toast(e.message, "danger");
          refresh();
        });
      },
      ruleForm: ({ line, group }) => (
        <RuleForm
          file={file}
          line={line}
          group={group}
          run={guard.run}
          onDone={(saved) => {
            setEditing(null);
            if (saved) refresh();
          }}
        />
      ),
    },
  };
}

function RuleForm({
  file,
  line,
  group,
  run,
  onDone,
}: {
  file: MemoryFile;
  line: number | null;
  group: string | null;
  run: ReturnType<typeof useSensitiveGuard>["run"];
  onDone: (saved: boolean) => void;
}) {
  const t = useT();
  const initial = useMemo(() => (line === null ? { rule: "", when: "", why: "" } : splitRule(itemText(file.content, line))), [file.content, line]);
  const [rule, setRule] = useState(initial.rule);
  const [when, setWhen] = useState(initial.when);
  const [why, setWhy] = useState(initial.why);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const send = async (op: "add" | "change" | "remove", done: MessageKey) => {
    setBusy(true);
    try {
      const sent = await run((allowSensitive) =>
        request("POST", "/api/line", { path: file.path, version: file.version, op, line, group, rule: rule.trim(), when: when.trim(), why: why.trim(), allowSensitive }),
      );
      if (sent) {
        toast(t(done), "success");
        onDone(true);
      }
    } catch (e) {
      toast((e as Error).message, "danger");
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    if (rule.trim().length >= 3) void send(line === null ? "add" : "change", "app.rule.saved");
  };

  return (
    <form
      className="rule-form"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onDone(false);
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") save();
      }}
    >
      <textarea className="input" rows={2} value={rule} onChange={(e) => setRule(e.target.value)} aria-label={t("app.rule.text")} autoFocus />
      <div className="rule-form-scope">
        <label className="field">
          <span>{t("app.rule.when")}</span>
          <input className="input" value={when} onChange={(e) => setWhen(e.target.value)} placeholder={t("app.rule.optional")} />
        </label>
        <label className="field">
          <span>{t("app.rule.why")}</span>
          <input className="input" value={why} onChange={(e) => setWhy(e.target.value)} placeholder={t("app.rule.optional")} />
        </label>
      </div>
      <div className="rule-form-actions">
        {line !== null && (
          <Button kind="ghost" className="btn-danger-text" disabled={busy} onClick={() => (confirmDelete ? void send("remove", "app.rule.deleted") : setConfirmDelete(true))}>
            {confirmDelete ? t("app.rule.deleteConfirm") : t("app.rule.delete")}
          </Button>
        )}
        <span className="spacer" />
        <Button kind="ghost" onClick={() => onDone(false)}>
          {t("app.common.cancel")}
        </Button>
        <Button kind="primary" type="submit" busy={busy} disabled={rule.trim().length < 3}>
          {t("app.editor.save")}
        </Button>
      </div>
    </form>
  );
}

/** Rename a note or move it to another folder: a new path, the same content and history on GitHub. */
function MoveDialog({ open, onClose, file, files }: { open: boolean; onClose: () => void; file: MemoryFile; files: MemoryEntry[] }) {
  const t = useT();
  const folderOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/") + 1) : "");
  const [name, setName] = useState("");
  const [folder, setFolder] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setName(file.path.split("/").pop()!.replace(/\.md$/i, ""));
    setFolder(folderOf(file.path));
    setError(null);
  }, [open, file.path]);

  const folders = [...new Set(["", ...files.map((f) => folderOf(f.path))])].sort((a, b) => a.localeCompare(b));
  const to = `${folder}${slugify(name)}.md`;
  const exists = to !== file.path && files.some((f) => f.path === to);
  const valid = slugify(name).length > 0 && !exists;

  const move = async () => {
    if (!valid) return;
    if (to === file.path) return onClose();
    setBusy(true);
    setError(null);
    try {
      await request("POST", "/api/move", { from: file.path, to, version: file.version });
      toast(t("app.move.done", { path: to }), "success");
      invalidate("/api/memory", "/api/history");
      onClose();
      navigate(noteHref(to));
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
      title={t("app.move.title")}
      footer={
        <>
          <Button kind="ghost" onClick={onClose}>
            {t("app.common.cancel")}
          </Button>
          <Button kind="primary" busy={busy} disabled={!valid} onClick={move}>
            {t("app.move.confirm")}
          </Button>
        </>
      }
    >
      <form
        className="form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          void move();
        }}
      >
        <label className="field">
          <span>{t("app.move.name")}</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </label>
        <label className="field">
          <span>{t("app.move.folder")}</span>
          <select className="input" value={folder} onChange={(e) => setFolder(e.target.value)}>
            {folders.map((f) => (
              <option key={f} value={f}>
                {f || t("app.move.top")}
              </option>
            ))}
          </select>
        </label>
        <p className="muted small">
          {exists ? t("app.move.exists") : withNodes(t("app.move.willBe"), { path: <span className="mono">{to}</span> })}
        </p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}

// ---- editing --------------------------------------------------------------------------------

function Editor({ file, onDone }: { file: MemoryFile; onDone: () => void }) {
  const t = useT();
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
        toast(t("app.editor.saved"), "success");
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
      toast(t("app.editor.deleted"));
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
    if (changed && !window.confirm(t("app.editor.discardConfirm"))) return;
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
          <Lock size={15} aria-hidden /> {t("app.editor.protected")}
        </p>
      )}
      <textarea
        className="editor-text"
        value={content}
        onChange={(e) => setContent(e.target.value)}
        spellCheck
        aria-label={t("app.editor.contentLabel", { path: file.path })}
        autoFocus
      />
      <div className="editor-bar">
        <input
          className="input"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={t("app.editor.reasonPlaceholder")}
          aria-label={t("app.editor.reasonLabel")}
          maxLength={100}
        />
        <div className="editor-buttons">
          <IconButton label={t("app.editor.delete")} className="danger" onClick={() => setDeleting(true)}>
            <Trash2 size={17} />
          </IconButton>
          <Button kind="ghost" onClick={cancel}>
            {t("app.common.cancel")}
          </Button>
          <Button kind="primary" type="submit" busy={saving}>
            {t("app.editor.save")}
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
        title={t("app.editor.deleteTitle")}
        footer={
          <>
            <Button kind="ghost" onClick={() => setDeleting(false)}>
              {t("app.common.cancel")}
            </Button>
            <Button kind="danger" busy={saving} onClick={remove}>
              {t("app.editor.deleteConfirm")}
            </Button>
          </>
        }
      >
        <p>{withNodes(t("app.editor.deleteText"), { path: <span className="mono">{file.path}</span> })}</p>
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

type Place = "project" | "journal" | "root";

function NewNoteDialog({ open, onClose, files, proposalsFile }: { open: boolean; onClose: () => void; files: MemoryEntry[]; proposalsFile: string }) {
  const t = useT();
  const session = useApi<Session>("/api/session");
  const [place, setPlace] = useState<Place>("project");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const month = new Date().toISOString().slice(0, 7);
  // New notes follow the memory's language (its folders and template), not the interface's.
  const memoryLang: MemoryLang = session.data?.memoryLang ?? (proposalsFile === "proposals.md" ? "en" : "it");
  const layout = LAYOUTS[memoryLang];

  useEffect(() => {
    if (open) {
      setName("");
      setError(null);
    }
  }, [open]);

  const path =
    place === "journal" ? `${layout.journal}${month}.md` : name.trim() ? `${place === "project" ? layout.projects : ""}${slugify(name)}.md` : "";
  const exists = files.some((f) => f.path === path);

  const create = async () => {
    if (!path || exists) return;
    setBusy(true);
    setError(null);
    try {
      let content = place === "journal" ? `${layout.journalHeading(`${monthOf(month, memoryLang)} ${month.slice(0, 4)}`)}\n\n` : `# ${name.trim()}\n\n`;
      if (place === "project" && files.some((f) => f.path === layout.projectTemplate)) {
        const template = await request<MemoryFile>("GET", `/api/file?path=${encodeURIComponent(layout.projectTemplate)}`);
        content = /^#\s+.*$/m.test(template.content) ? template.content.replace(/^#\s+.*$/m, `# ${name.trim()}`) : `# ${name.trim()}\n\n${template.content}`;
      }
      await request("PUT", "/api/file", { path, content, reason: t("app.newNote.reason", { path }) });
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
      title={t("app.newNote.title")}
      footer={
        <>
          <Button kind="ghost" onClick={onClose}>
            {t("app.common.cancel")}
          </Button>
          <Button kind="primary" busy={busy} disabled={!path || exists} onClick={create}>
            {t("app.newNote.create")}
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
          label={t("app.newNote.kind")}
          value={place}
          onChange={setPlace}
          options={[
            { value: "project", label: t("app.newNote.project") },
            { value: "journal", label: t("app.newNote.journal") },
            { value: "root", label: t("app.newNote.other") },
          ]}
        />
        {place !== "journal" && (
          <label className="field">
            <span>{t("app.newNote.name")}</span>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={place === "project" ? t("app.newNote.projectPlaceholder") : t("app.newNote.otherPlaceholder")}
              autoFocus
            />
          </label>
        )}
        {path && (
          <p className="muted small">
            {withNodes(t("app.newNote.willBe"), { path: <span className="mono">{path}</span> })}
            {exists && ` · ${t("app.newNote.exists")}`}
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

function HistoryDialog({
  open,
  onClose,
  commits,
  title,
  file,
}: {
  open: boolean;
  onClose: () => void;
  commits: Change[];
  title: string;
  file: MemoryFile | undefined;
}) {
  const t = useT();
  const [openSha, setOpenSha] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) {
      setOpenSha(null);
      setConfirm(null);
    }
  }, [open]);

  const restore = async (sha: string) => {
    if (!file) return;
    if (confirm !== sha) return setConfirm(sha);
    setBusy(true);
    try {
      await request("POST", "/api/restore", { path: file.path, sha, version: file.version });
      toast(t("app.history.restored"), "success");
      invalidate("/api/memory", `/api/file?path=${encodeURIComponent(file.path)}`, "/api/history", "/api/activity");
      onClose();
    } catch (e) {
      toast((e as Error).message, "danger");
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title={t("app.history.title", { title })} wide>
      <ul className="changes">
        {commits.map((c, i) => (
          <ChangeRow
            key={c.sha}
            change={c}
            when={dayAndTime(c.date)}
            open={openSha === c.sha}
            onToggle={() => setOpenSha(openSha === c.sha ? null : c.sha)}
            actions={
              i === 0 || !file
                ? undefined
                : () => (
                    <Button kind="secondary" busy={busy} onClick={() => restore(c.sha)}>
                      {confirm === c.sha ? t("app.history.restoreConfirm") : t("app.history.restore")}
                    </Button>
                  )
            }
          />
        ))}
      </ul>
    </Dialog>
  );
}
