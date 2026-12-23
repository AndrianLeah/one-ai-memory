/** Beside a note: its outline, who wrote it, which notes mention it, and its file on GitHub. */

import { ArrowRight, ExternalLink } from "lucide-react";
import type { Change, MemoryFile } from "../../api/index.ts";
import { useApi } from "../../api/index.ts";
import { NewTabLink } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { fileUrl } from "../../outside.ts";
import { noteHref, onLinkClick } from "../../router.ts";
import { fileSize } from "../../size.ts";
import type { Outline } from "./use-outline.ts";
import { Writers } from "./writers.tsx";

export function NoteAside({ path, file, outline, commits, onHistory }: { path: string; file: MemoryFile | undefined; outline: Outline; commits: Change[]; onHistory: () => void }) {
  const t = useT();
  const session = useApi("GET /api/session");
  const links = useApi("GET /api/links", { path });
  return (
    <aside className="note-aside" aria-label={t("app.note.details")}>
      {outline.items.length > 0 && (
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
          <Writers commits={commits.slice(0, 3)} />
          <button type="button" className="link-button" onClick={onHistory}>
            {t("app.note.fullHistory")} <ArrowRight size={15} aria-hidden />
          </button>
        </section>
      )}
      {links.data && links.data.backlinks.length > 0 && (
        <section className="card side-card">
          <h2 className="eyebrow">{t("app.note.mentionedIn")}</h2>
          <ul className="backlinks">
            {links.data.backlinks.map((link) => (
              <li key={link.path}>
                <a href={noteHref(link.path)} onClick={onLinkClick}>
                  {link.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {file && session.data && (
        <section className="card side-card side-card-accent">
          <h2 className="eyebrow eyebrow-accent">{t("app.note.file")}</h2>
          <p className="mono file-path">{path}</p>
          <p className="muted small">
            {fileSize(new TextEncoder().encode(file.content).byteLength)} · {file.protected ? t("app.note.fileProtected") : t("app.note.fileOpen")}
          </p>
          <NewTabLink className="link-button" href={fileUrl(session.data.repo, session.data.branch, path)}>
            {t("app.note.openOnGitHub")} <ExternalLink size={14} aria-hidden />
          </NewTabLink>
        </section>
      )}
    </aside>
  );
}
