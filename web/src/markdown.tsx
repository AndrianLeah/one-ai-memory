/**
 * Renders a memory note. Raw HTML in the Markdown is never rendered (react-markdown
 * ignores it without rehype-raw) and unsafe link protocols are dropped: notes are
 * written by AI assistants and must not be able to run anything in this page.
 */

import { Check, Copy, Pencil, Plus } from "lucide-react";
import { type ComponentProps, createContext, createElement, memo, type ReactNode, useContext, useEffect, useRef } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { NewTabLink } from "./components/ui.tsx";
import { useCopy } from "./hooks.ts";
import { t, tn, useT } from "./i18n/index.ts";
import { type Brief, noteLink, plain, remarkMemory } from "./note-tree.ts";
import { onLinkClick, takeHeading } from "./router.ts";
import { shortDate } from "./time.ts";

/** The note being read and the notes there are: what its links to other notes are resolved with. */
export const NotePlaceContext = createContext<{ path: string; paths: ReadonlySet<string> }>({ path: "", paths: new Set() });

/** Links between notes stay in the app; other links open in a new tab, without a referrer. */
function Link({ href = "", children, node: _node, ...rest }: ComponentProps<"a"> & { node?: unknown }) {
  const { path, paths } = useContext(NotePlaceContext);
  const target = noteLink(href, path, paths);
  if (target === null) {
    return (
      <NewTabLink {...rest} href={href}>
        {children}
      </NewTabLink>
    );
  }
  return (
    <a {...rest} href={target} onClick={target.startsWith("#") ? undefined : onLinkClick}>
      {children}
    </a>
  );
}

/** Remote images are blocked by the page's security policy: say so instead of a broken image. */
function Image({ src, alt }: ComponentProps<"img"> & { node?: unknown }) {
  if (typeof src === "string" && /^https?:/i.test(src)) {
    return <span className="img-blocked">{alt ? t("app.markdown.imageBlockedAlt", { alt }) : t("app.markdown.imageBlocked")}</span>;
  }
  return <img src={typeof src === "string" ? src : undefined} alt={alt ?? ""} />;
}

function Table({ node: _node, ...props }: ComponentProps<"table"> & { node?: unknown }) {
  return (
    <div className="table-wrap">
      <table {...props} />
    </div>
  );
}

// ---- editing from the page: rule cards, new rules, next steps --------------------------------

/** What the note's page lets the owner do on its lines; absent while reading only (search, previews). */
export interface NoteEdit {
  /** "line:<n>" while a rule is edited (its 0-based line), "add:<group>" while a rule is added. */
  editing: string | null;
  setEditing: (key: string) => void;
  /** What the owner asked of the task on a line, while it is being saved; refused, the box goes back. */
  asked: (line: number) => boolean | undefined;
  toggleTask: (line: number, done: boolean) => void;
  /** The form, where `editing` says. */
  ruleForm: () => ReactNode;
}

export const NoteEditContext = createContext<NoteEdit | null>(null);

type Hast = { position?: { start: { line: number } } };
const lineOf = (node: unknown) => ((node as Hast | undefined)?.position?.start.line ?? 0) - 1;

/** The task a checkbox is of: its line, and its own words (not its nested lists), the box's accessible name. */
const TaskContext = createContext<{ line: number; text: string } | null>(null);

type HastElement = { type?: string; tagName?: string; value?: unknown; children?: HastElement[] };
function ownText(node: unknown): string {
  const children = (node as HastElement | undefined)?.children ?? [];
  return children
    .filter((child) => !(child.type === "element" && (child.tagName === "ul" || child.tagName === "ol")))
    .map((child) => plain(child))
    .join("")
    .trim();
}

function ListItem(props: ComponentProps<"li"> & { node?: unknown; "data-rule"?: string }) {
  if (!props.className?.includes("task-list-item")) return <ListItemBody {...props} />;
  return (
    <TaskContext.Provider value={{ line: lineOf(props.node), text: ownText(props.node) }}>
      <ListItemBody {...props} />
    </TaskContext.Provider>
  );
}

function ListItemBody({ node, children, className, ...rest }: ComponentProps<"li"> & { node?: unknown; "data-rule"?: string }) {
  const edit = useContext(NoteEditContext);
  const line = lineOf(node);
  if (edit && rest["data-rule"] !== undefined) {
    if (edit.editing === `line:${line}`) {
      return <li className="rule-editing">{edit.ruleForm()}</li>;
    }
    return (
      <li {...rest} className={className}>
        {children}
        <button type="button" className="rule-edit" aria-label={t("app.rule.edit")} title={t("app.rule.edit")} onClick={() => edit.setEditing(`line:${line}`)}>
          <Pencil size={15} aria-hidden />
        </button>
      </li>
    );
  }
  return (
    <li {...rest} className={className}>
      {children}
    </li>
  );
}

/** A list of rules ends with "Add a rule", which opens the form in its place. */
function rulesList(Tag: "ul" | "ol") {
  return function RulesList({ node: _node, children, ...rest }: ComponentProps<"ul"> & { node?: unknown; "data-group"?: string }) {
    const edit = useContext(NoteEditContext);
    const group = rest["data-group"];
    const list = createElement(Tag, rest, children);
    if (!edit || group === undefined) return list;
    return (
      <>
        {list}
        {edit.editing === `add:${group}` ? (
          <div className="rule-editing rule-add-form">{edit.ruleForm()}</div>
        ) : (
          <button type="button" className="rule-add" onClick={() => edit.setEditing(`add:${group}`)}>
            <Plus size={15} aria-hidden /> {t("app.rule.add")}
          </button>
        )}
      </>
    );
  };
}

/** A next step's box: ticked from the page when it can edit, read-only elsewhere. */
function TaskBox({ line, text, done }: { line: number; text: string; done: boolean }) {
  const edit = useContext(NoteEditContext);
  return (
    <input
      type="checkbox"
      aria-label={text || undefined}
      checked={edit?.asked(line) ?? done}
      disabled={!edit}
      onChange={(event) => edit?.toggleTask(line, event.target.checked)}
    />
  );
}

function Checkbox({ checked }: ComponentProps<"input"> & { node?: unknown }) {
  const task = useContext(TaskContext);
  return <TaskBox line={task?.line ?? -1} text={task?.text ?? ""} done={checked ?? false} />;
}

function Aside({ node: _node, className, children, ...rest }: ComponentProps<"aside"> & { node?: unknown; "data-brief"?: string }) {
  if (!className?.includes("note-brief") || !rest["data-brief"]) return <aside className={className}>{children}</aside>;
  const brief = JSON.parse(rest["data-brief"]) as Brief;
  const shown = brief.tasks.slice(0, 3);
  return (
    <aside className="note-brief" aria-label={t("app.brief.label")}>
      {brief.status && (
        <div>
          <p className="eyebrow">{t("app.brief.status")}</p>
          <p>{brief.status}</p>
        </div>
      )}
      {shown.length > 0 && (
        <div>
          <p className="eyebrow">{tn("app.brief.next", brief.tasks.length)}</p>
          <ul className="contains-task-list">
            {shown.map((task) => (
              <li key={task.line} className="task-list-item">
                <TaskBox line={task.line} text={task.text} done={false} /> {task.text}
              </li>
            ))}
          </ul>
          {brief.tasks.length > shown.length && <p className="muted small">{tn("app.brief.more", brief.tasks.length - shown.length)}</p>}
        </div>
      )}
      {brief.decision && (
        <div>
          <p className="eyebrow">
            {brief.decision.date ? t("app.brief.decisionOn", { date: shortDate(`${brief.decision.date}T12:00:00`) }) : t("app.brief.decision")}
          </p>
          <p>{brief.decision.text}</p>
        </div>
      )}
    </aside>
  );
}

/** Wraps fenced code blocks with an unobtrusive top-right copy icon button. */
function CodeBlock({ node: _node, children, ...rest }: ComponentProps<"pre"> & { node?: unknown }) {
  const code = useRef<HTMLPreElement>(null);
  const { copied, copy } = useCopy(code);
  const label = t(copied ? "app.markdown.copied" : "app.markdown.copyCode");

  return (
    <div className="code-block">
      <pre ref={code} {...rest}>
        {children}
      </pre>
      <button
        type="button"
        className="code-copy"
        data-copied={copied || undefined}
        aria-label={label}
        title={label}
        onClick={() => void copy((code.current?.textContent ?? "").replace(/\n$/, ""))}
      >
        {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
      </button>
      {/* A changed aria-label isn't announced: screen readers hear "Copied" from here. */}
      <span className="sr-only" aria-live="polite">
        {copied ? t("app.markdown.copied") : ""}
      </span>
    </div>
  );
}

const components = { a: Link, img: Image, table: Table, pre: CodeBlock, li: ListItem, ul: rulesList("ul"), ol: rulesList("ol"), input: Checkbox, aside: Aside };
const remarkPlugins = [remarkGfm, remarkMemory];

export const MarkdownView = memo(function MarkdownView({ content }: { content: string }) {
  useT(); // the rule tags and blocked-image notes are in the interface language
  // The address may name a heading (#…): its text is on the page only now.
  useEffect(() => {
    const heading = takeHeading();
    if (heading) document.getElementById(heading)?.scrollIntoView();
  }, []);
  return (
    <Markdown remarkPlugins={remarkPlugins} components={components}>
      {content}
    </Markdown>
  );
});
