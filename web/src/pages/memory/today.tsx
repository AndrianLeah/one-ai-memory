/** Today, the memory's first page: the projects and their next steps, what needs care, what waits and what is new. */

import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { type MemoryIndex, type ProjectCard, type Today, useApi } from "../../api/index.ts";
import { ErrorNote, Loading } from "../../components/ui.tsx";
import { getLang, tn, useLang, useT } from "../../i18n/index.ts";
import { libraryTitle } from "../../library.ts";
import { contextBudget, issueText, lastVisit } from "../../memory/today.ts";
import { hrefOf, noteHref, onLinkClick } from "../../router.ts";
import { ago } from "../../time.ts";
import { toast } from "../../toast.ts";
import { useMemoryLang } from "./memory-lang.ts";
import { useStepTicks } from "./step-ticks.ts";
import { useArchive } from "./use-archive.ts";
import { Writers } from "./writers.tsx";

export function TodayView({ index }: { index: MemoryIndex }) {
  const t = useT();
  const lang = useLang();
  const today = useApi("GET /api/today");
  const [since] = useState(() => lastVisit());
  useEffect(() => {
    document.title = `${t("app.today.title")} · One AI Memory`;
  }, [t, lang]);
  const { data } = today;
  const health = data && <Health today={data} index={index} />;

  return (
    <>
      <article className="card note-card today">
        <div className="note-body">
          <p className="eyebrow eyebrow-accent">{new Intl.DateTimeFormat(getLang(), { weekday: "long", day: "numeric", month: "long" }).format(new Date())}</p>
          <div className="prose">
            <h1>{t("app.today.title")}</h1>
            <p className="today-lede">{t("app.today.lede")}</p>
          </div>
          {today.error && <ErrorNote error={today.error} onRetry={today.reload} />}
          {!data && !today.error && <Loading />}
          {data && (
            <>
              {/* What needs care comes first when there is some; a healthy memory waits at the end. */}
              {data.issues.length > 0 && health}
              <h2 className="today-heading">{t("app.today.projects")}</h2>
              {data.projects.length === 0 && <p className="muted">{t("app.today.noProjects")}</p>}
              <ul className="today-projects">
                {data.projects.map((project) => (
                  <Project key={project.path} project={project} />
                ))}
              </ul>
              {data.issues.length === 0 && health}
            </>
          )}
        </div>
      </article>
      <aside className="note-aside" aria-label={t("app.note.details")}>
        {data && data.proposals > 0 && (
          <section className="card side-card side-card-accent">
            <h2 className="eyebrow eyebrow-accent">{t("app.today.waiting")}</h2>
            <p className="small">{tn("app.today.proposals", data.proposals)}</p>
            <a className="link-button" href={hrefOf({ page: "proposals" })} onClick={onLinkClick}>
              {t("app.today.openProposals")} <ArrowRight size={15} aria-hidden />
            </a>
          </section>
        )}
        <Recent since={since} />
      </aside>
    </>
  );
}

function Project({ project }: { project: ProjectCard }) {
  const t = useT();
  const ticks = useStepTicks();
  const { path, version } = project;
  const stepOf = ({ line, text, twin }: ProjectCard["next"][number]) => ({ path, line, text: twin ? "" : text });
  const tick = async (step: ProjectCard["next"][number], done: boolean) => {
    if (!version) return;
    const undo = await ticks.tick({ ...stepOf(step), version, done });
    if (!undo || !done) return;
    const reopen = async () => {
      if (await undo()) toast(t("app.today.stepReopened"));
    };
    toast(t("app.today.stepDone"), "success", { label: t("app.common.undo"), run: () => void reopen() });
  };
  return (
    <li className="today-project">
      <p className="today-project-head">
        <a href={noteHref(path)} onClick={onLinkClick}>
          {project.title}
        </a>
        {project.status && <span className="muted">{project.status}</span>}
        {project.updated && <span className="today-when">{ago(project.updated)}</span>}
      </p>
      {project.next.length === 0 ? (
        <p className="muted small">{t("app.today.noSteps")}</p>
      ) : (
        <ul className="today-steps">
          {project.next.map((step) => (
            <li key={step.line}>
              <input type="checkbox" aria-label={step.text} checked={ticks.asked(stepOf(step)) ?? false} onChange={(e) => void tick(step, e.target.checked)} />
              <span>{step.text}</span>
            </li>
          ))}
          {project.open > project.next.length && <li className="muted small">{tn("app.brief.more", project.open - project.next.length)}</li>}
        </ul>
      )}
    </li>
  );
}

/** How much every chat starts from, and the notes that need care. */
function Health({ today, index }: { today: Today; index: MemoryIndex }) {
  const t = useT();
  // The names the library gives ("December journal"), so a note is called the same everywhere.
  const titleOf = (path: string) => {
    const entry = index.files.find((file) => file.path === path);
    return entry ? libraryTitle(entry, index.proposalsFile) : path;
  };
  const share = t("app.today.contextShare", { percent: today.contextPercent });
  return (
    <>
      <h2 className="today-heading">{t("app.today.health")}</h2>
      <section className="today-health">
        <p>{t("app.today.budget", contextBudget(today.contextBytes))}</p>
        <span className="meter" role="meter" aria-valuenow={today.contextPercent} aria-valuemin={0} aria-valuemax={100} aria-label={share}>
          <span style={{ width: `${Math.min(100, today.contextPercent)}%` }} />
        </span>
        <p className="muted small">{share}</p>
        {today.issues.length === 0 ? (
          <p className="muted small">{t("app.today.healthy")}</p>
        ) : (
          <ul className="today-issues">
            {today.issues.map((issue, i) => {
              const version = issue.kind === "stale" && today.projects.find((project) => project.path === issue.path)?.version;
              return (
                // By its note, so that a button whose request is on its way stays the same one when the rows above it go.
                <li key={issue.kind === "stale" ? issue.path : i}>
                  <span className="issue-dot" aria-hidden />
                  <span>{issueText(issue, titleOf)}</span>
                  {issue.kind === "stale" && version ? (
                    <ArchiveButton path={issue.path} version={version} proposalsFile={index.proposalsFile} />
                  ) : (
                    "path" in issue && (
                      <a className="link-button" href={noteHref(issue.path)} onClick={onLinkClick}>
                        {t("app.today.open")}
                      </a>
                    )
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

/** Each project has its own: archiving one doesn't make another wait. */
function ArchiveButton({ path, version, proposalsFile }: { path: string; version: string; proposalsFile: string }) {
  const t = useT();
  const archive = useArchive(useMemoryLang(proposalsFile));
  return (
    <button type="button" className="link-button" disabled={archive.busy} onClick={() => void archive.run({ path, version })}>
      {t("app.note.archive")}
    </button>
  );
}

/** What the assistants did since the last visit. */
function Recent({ since }: { since: string | null }) {
  const t = useT();
  const activity = useApi("GET /api/activity");
  const recent = (activity.data?.commits ?? []).filter((change) => change.client !== "web" && (!since || change.date > since));
  return (
    <section className="card side-card">
      <h2 className="eyebrow">{since ? tn("app.today.sinceVisit", recent.length) : t("app.today.lately")}</h2>
      {recent.length === 0 ? <p className="muted small">{t("app.today.nothingNew")}</p> : <Writers commits={recent.slice(0, 4)} />}
      <a className="link-button" href={hrefOf({ page: "activity" })} onClick={onLinkClick}>
        {t("app.connections.allActivity")} <ArrowRight size={15} aria-hidden />
      </a>
    </section>
  );
}
