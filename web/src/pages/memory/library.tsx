/** Every note, by kind, on the left; on a phone, a button that opens the list. */

import { Archive, BookOpen, Clock, FileText, Inbox, Lock, Plus, Sparkles } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import type { MemoryIndex, Resource } from "../../api/index.ts";
import { IconButton, Loading } from "../../components/ui.tsx";
import { tn, useLang, useT } from "../../i18n/index.ts";
import { groupNotes, initials, libraryTitle, type NoteKind } from "../../library.ts";
import { noteHref, onLinkClick } from "../../router.ts";
import { ago } from "../../time.ts";
import { NewNoteDialog } from "./new-note-dialog.tsx";

const ICONS: Record<NoteKind, (title: string) => ReactNode> = {
  archived: () => <Archive size={16} />,
  context: () => <Lock size={16} />,
  proposals: () => <Inbox size={16} />,
  lessons: () => <Sparkles size={16} />,
  journal: () => <Clock size={16} />,
  template: () => <FileText size={16} />,
  project: (title) => <span className="letter">{initials(title)}</span>,
  note: () => <FileText size={16} />,
};

export function Library({ index, current, onMade }: { index: Resource<MemoryIndex>; current: string | null; onMade: (path: string) => void }) {
  const t = useT();
  const lang = useLang();
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState(false);
  const { files = [], proposals = 0, proposalsFile = "" } = index.data ?? {};
  // Titles and group names are in the interface language: computed again when it changes.
  const groups = useMemo(() => groupNotes(files, proposals, proposalsFile), [index.data, lang]);
  const lastChange = files.reduce<string | null>((latest, { updated }) => (updated && (!latest || updated > latest) ? updated : latest), null);
  const currentEntry = files.find((file) => file.path === current);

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
        <span>{currentEntry ? libraryTitle(currentEntry, proposalsFile) : t("app.library.allNotes")}</span>
        <span className="muted">{tn("app.library.notes", files.length)}</span>
      </button>
      <nav className="library-groups" aria-label={t("app.library.navLabel")} onClick={() => setOpen(false)}>
        {index.loading && !index.data && <Loading />}
        {groups.map((group) => {
          const list = (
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
                      {ICONS[shown.is](shown.title)}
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
          );
          return group.id === "archived" ? (
            <details key={group.id} className="library-group library-archived" open={group.items.some(({ file }) => file.path === current)}>
              <summary className="eyebrow">
                {group.name} · {group.items.length}
              </summary>
              {list}
            </details>
          ) : (
            <div key={group.id} className="library-group">
              <h3 className="eyebrow">{group.name}</h3>
              {list}
            </div>
          );
        })}
      </nav>
      {index.data && (
        <p className="library-foot">
          <span className="dot-ok" aria-hidden /> {tn("app.library.notes", files.length)}
          {lastChange && <> · {t("app.library.updated", { when: ago(lastChange) })}</>}
        </p>
      )}
      <NewNoteDialog open={creating} onClose={() => setCreating(false)} files={files} proposalsFile={proposalsFile} onMade={onMade} />
    </aside>
  );
}
