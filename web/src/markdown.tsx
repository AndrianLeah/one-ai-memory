/**
 * Renders a memory note. Raw HTML in the Markdown is never rendered (react-markdown
 * ignores it without rehype-raw) and unsafe link protocols are dropped: notes are
 * written by AI assistants and must not be able to run anything in this page.
 */

import type { Heading, List, ListItem, Paragraph, PhrasingContent, Root, RootContent } from "mdast";
import { Check, Copy, Pencil, Plus } from "lucide-react";
import { type ComponentProps, createContext, createElement, memo, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "./components/ui.tsx";
import { t, useT } from "./i18n/index.ts";
import { noteHref, onLinkClick } from "./router.ts";
import { shortDate } from "./time.ts";

export function slug(text: string): string {
  return (
    "s-" +
    text
      .normalize("NFD")
      .replace(/\p{M}+/gu, "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "")
  );
}

function plain(node: { value?: unknown; children?: unknown[] }): string {
  if (typeof node.value === "string") return node.value;
  return (node.children ?? []).map((child) => plain(child as { value?: unknown; children?: unknown[] })).join("");
}

const TAG_SOURCE = String.raw`\b(Quando(?: si applica)?|Perch[eé]|When|Why)\s*:\s*`;
const FIRST_TAG = new RegExp(TAG_SOURCE, "iu");

/** "Usa pnpm. Quando: build. Perché: lockfile." → text, then one tag per "Quando:"/"Perché:". */
function splitRuleTags(paragraph: Paragraph): void {
  const children = paragraph.children;
  for (let i = 0; i < children.length; i++) {
    const child = children[i]!;
    if (child.type !== "text") continue;
    const match = FIRST_TAG.exec(child.value);
    if (!match) continue;
    const tail = child.value.slice(match.index) + children.slice(i + 1).map((c) => plain(c as never)).join("");
    const head = child.value.slice(0, match.index).replace(/\s+$/, "");
    const kept: PhrasingContent[] = [...children.slice(0, i)];
    if (head) kept.push({ type: "text", value: head });
    const tags: Array<{ label: string }> = [];
    const parts = [...tail.matchAll(new RegExp(TAG_SOURCE, "giu"))];
    parts.forEach((part, k) => {
      const start = part.index! + part[0].length;
      const end = k + 1 < parts.length ? parts[k + 1]!.index! : tail.length;
      const value = tail.slice(start, end).trim().replace(/[.;,]$/, "");
      const when = /^(quando|when)/i.test(part[1]!);
      if (value) tags.push({ label: t(when ? "app.markdown.when" : "app.markdown.why", { value }) });
    });
    kept.push({
      type: "ruleTags",
      data: { hName: "span", hProperties: { className: ["rule-tags"] } },
      children: tags.map((tag) => ({
        type: "ruleTag",
        data: { hName: "span", hProperties: { className: ["tag"] } },
        children: [{ type: "text", value: tag.label }],
      })),
    } as unknown as PhrasingContent);
    paragraph.children = kept;
    return;
  }
}

/** A heading that introduces rules: "Regole globali", "Regole del progetto", "Global rules", "Project rules". */
const RULES_HEADING = /^(?:regole|rules)\b|\brules$/i;

const STATUS = /^(?:status|stato)$/i;
const NEXT = /^(?:next steps|prossimi passi)$/i;
const DECISIONS = /^(?:decisions|decisioni)$/i;
const DATED = /^(\d{4}-\d{2}-\d{2})\s*[:·-]\s*/;

export interface Brief {
  status: string | null;
  /** Open next steps, with their 0-based line in the note (to tick them). */
  tasks: Array<{ line: number; text: string }>;
  decision: { date: string | null; text: string } | null;
}

/**
 * A note whose Status and Next steps come after other sections (rules, traps…) gets a
 * summary of them right under its title: what a session needs to pick up the work.
 */
function briefOf(tree: Root): { brief: Brief; at: number } | null {
  const nodes = tree.children as RootContent[];
  const h2 = nodes.flatMap((node, i) => (node.type === "heading" && (node as Heading).depth <= 2 && (node as Heading).depth > 1 ? [i] : []));
  const sectionOf = (pattern: RegExp) => {
    const start = h2.find((i) => pattern.test(plain(nodes[i] as Heading).trim()));
    if (start === undefined) return null;
    const end = h2.find((i) => i > start) ?? nodes.length;
    return { start, body: nodes.slice(start + 1, end) };
  };
  const status = sectionOf(STATUS);
  const next = sectionOf(NEXT);
  if (!status && !next) return null;
  if (h2[0] === status?.start || h2[0] === next?.start) return null; // already at the top
  const first = status?.body.find((n) => n.type === "paragraph" || n.type === "list");
  const statusText = first ? plain(first.type === "list" ? ((first as List).children[0] ?? first) : first).replace(DATED, "").trim() : "";
  const tasks = (next?.body ?? [])
    .filter((n): n is List => n.type === "list")
    .flatMap((list) => list.children as ListItem[])
    .filter((item) => item.checked === false)
    .map((item) => ({ line: (item.position?.start.line ?? 1) - 1, text: plain(item).trim() }));
  const decisions = (sectionOf(DECISIONS)?.body ?? [])
    .filter((n): n is List => n.type === "list")
    .flatMap((list) => list.children as ListItem[])
    .map((item) => {
      const text = plain(item).trim();
      return { date: DATED.exec(text)?.[1] ?? null, text: text.replace(DATED, "") };
    });
  const latest = decisions.reduce<(typeof decisions)[number] | null>((best, d) => (!best || (d.date ?? "") >= (best.date ?? "") ? d : best), null);
  if (!statusText && !tasks.length) return null;
  return { brief: { status: statusText.length > 260 ? `${statusText.slice(0, 259)}…` : statusText || null, tasks, decision: latest }, at: h2[0]! };
}

/**
 * Heading ids for the outline, and rule cards for lists under a rules heading. Deeper
 * headings under it ("### Answers") group its rules, numbered across the groups.
 */
function remarkMemory() {
  return (tree: Root) => {
    const summary = briefOf(tree);
    if (summary) {
      (tree.children as RootContent[]).splice(summary.at, 0, {
        type: "noteBrief",
        data: { hName: "aside", hProperties: { className: ["note-brief"], dataBrief: JSON.stringify(summary.brief) } },
      } as unknown as RootContent);
    }
    const used = new Map<string, number>();
    /** The depth of the rules heading the lists are under, or 0. */
    let rulesDepth = 0;
    let rule = 0;
    /** The headings above, for a group's path as the server names it ("Global rules › Answers"). */
    const stack: Array<{ depth: number; title: string }> = [];
    for (const node of tree.children as RootContent[]) {
      if (node.type === "heading") {
        const heading = node as Heading;
        const text = plain(heading);
        let id = slug(text);
        const seen = used.get(id) ?? 0;
        used.set(id, seen + 1);
        if (seen) id = `${id}-${seen + 1}`;
        heading.data = { ...heading.data, hProperties: { ...(heading.data?.hProperties ?? {}), id } };
        while (stack.length && stack[stack.length - 1]!.depth >= heading.depth) stack.pop();
        stack.push({ depth: heading.depth, title: text.trim() });
        const opensRules = heading.depth <= 3 && RULES_HEADING.test(text.trim());
        if (opensRules && (!rulesDepth || heading.depth <= rulesDepth)) {
          rulesDepth = heading.depth;
          rule = 0;
        } else if (heading.depth <= rulesDepth) {
          rulesDepth = 0;
        }
      } else if (node.type === "list" && rulesDepth) {
        const list = node as List;
        const above = stack.filter((h) => h.depth > 1);
        const group = (above.length ? above : stack).map((h) => h.title).join(" › ");
        list.data = { ...list.data, hProperties: { className: ["rules"], dataGroup: group } };
        for (const item of list.children as ListItem[]) {
          rule += 1;
          item.data = { ...item.data, hProperties: { ...(item.data?.hProperties ?? {}), dataN: String(rule), dataRule: "" } };
          const first = item.children[0];
          if (first?.type === "paragraph") splitRuleTags(first);
        }
      }
    }
  };
}

/** Links between notes stay in the app; other links open in a new tab, without a referrer. */
function Link({ href = "", children, node: _node, ...rest }: ComponentProps<"a"> & { node?: unknown }) {
  const internal = /^(?![a-z][a-z0-9+.-]*:|\/\/|#)([^?#]+\.md)(#.*)?$/i.exec(href);
  if (internal) {
    const target = internal[1]!.replace(/^\.?\//, "");
    return (
      <a {...rest} href={noteHref(target)} onClick={onLinkClick}>
        {children}
      </a>
    );
  }
  if (href.startsWith("#")) return <a {...rest} href={href}>{children}</a>;
  return (
    <a {...rest} href={href} target="_blank" rel="noopener noreferrer">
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
  setEditing: (key: string | null) => void;
  toggleTask: (line: number, done: boolean) => void;
  ruleForm: (where: { line: number | null; group: string | null }) => ReactNode;
}

export const NoteEditContext = createContext<NoteEdit | null>(null);

type Hast = { position?: { start: { line: number } } };
const lineOf = (node: unknown) => ((node as Hast | undefined)?.position?.start.line ?? 0) - 1;

/** A task's own words (not its nested lists): its checkbox's accessible name. */
const TaskText = createContext<string | undefined>(undefined);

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
    <TaskText.Provider value={ownText(props.node)}>
      <ListItemBody {...props} />
    </TaskText.Provider>
  );
}

function ListItemBody({ node, children, className, ...rest }: ComponentProps<"li"> & { node?: unknown; "data-rule"?: string }) {
  const edit = useContext(NoteEditContext);
  const line = lineOf(node);
  if (edit && rest["data-rule"] !== undefined) {
    if (edit.editing === `line:${line}`) {
      return <li className="rule-editing">{edit.ruleForm({ line, group: null })}</li>;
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
  if (edit && className?.includes("task-list-item")) {
    return (
      <li
        {...rest}
        className={className}
        onChange={(event) => {
          const box = event.target as unknown as HTMLInputElement;
          if (box.type === "checkbox") edit.toggleTask(line, box.checked);
        }}
      >
        {children}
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
          <div className="rule-editing rule-add-form">{edit.ruleForm({ line: null, group })}</div>
        ) : (
          <button type="button" className="rule-add" onClick={() => edit.setEditing(`add:${group}`)}>
            <Plus size={15} aria-hidden /> {t("app.rule.add")}
          </button>
        )}
      </>
    );
  };
}

/** Next steps can be ticked from the page when it can edit; elsewhere they stay read-only. */
function Checkbox({ node: _node, disabled: _disabled, checked, ...rest }: ComponentProps<"input"> & { node?: unknown }) {
  const edit = useContext(NoteEditContext);
  const label = useContext(TaskText);
  return <input {...rest} aria-label={label || undefined} defaultChecked={checked} disabled={!edit} />;
}

function Aside({ node: _node, className, children, ...rest }: ComponentProps<"aside"> & { node?: unknown; "data-brief"?: string }) {
  const edit = useContext(NoteEditContext);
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
          <p className="eyebrow">{t("app.brief.next", { count: brief.tasks.length })}</p>
          <ul className="contains-task-list">
            {shown.map((task) => (
              <li
                key={task.line}
                className="task-list-item"
                onChange={(event) => {
                  const box = event.target as unknown as HTMLInputElement;
                  if (edit && box.type === "checkbox") edit.toggleTask(task.line, box.checked);
                }}
              >
                <input type="checkbox" aria-label={task.text} defaultChecked={false} disabled={!edit} /> {task.text}
              </li>
            ))}
          </ul>
          {brief.tasks.length > shown.length && <p className="muted small">{t("app.brief.more", { count: brief.tasks.length - shown.length })}</p>}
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
  const preRef = useRef<HTMLPreElement>(null);
  const [copiedAt, setCopiedAt] = useState(0);

  useEffect(() => {
    if (!copiedAt) return;
    const timer = window.setTimeout(() => setCopiedAt(0), 1800);
    return () => window.clearTimeout(timer);
  }, [copiedAt]);

  async function onCopy() {
    const el = preRef.current;
    if (!el) return;
    const text = (el.textContent ?? "").replace(/\n$/, "");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAt(Date.now());
    } catch {
      // As on the Connect page: the code is selected, and the toast says to copy it by hand.
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      toast(t("connect.copyFailed"), "danger");
    }
  }

  const copied = copiedAt > 0;
  const label = t(copied ? "app.markdown.copied" : "app.markdown.copyCode");

  return (
    <div className="code-block">
      <pre ref={preRef} {...rest}>
        {children}
      </pre>
      <button
        type="button"
        className="code-copy"
        data-copied={copied || undefined}
        aria-label={label}
        title={label}
        onClick={() => void onCopy()}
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
  return (
    <Markdown remarkPlugins={remarkPlugins} components={components}>
      {content}
    </Markdown>
  );
});

/**
 * Text without Markdown's emphasis and code marks: asterisks and backticks go, an
 * underscore goes only where it opens or closes emphasis ("_logs_"), never inside a
 * word ("memory_append", "snake_case").
 */
export function stripMarkup(text: string): string {
  return text.replace(/[*`]/g, "").replace(/(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, "");
}

/** A note's first heading, without the Markdown. */
export function titleFromMarkdown(content: string): string | null {
  const match = /^#\s+(.+)$/m.exec(content);
  return match ? stripMarkup(match[1]!).trim() : null;
}
