/**
 * Renders a memory note. Raw HTML in the Markdown is never rendered (react-markdown
 * ignores it without rehype-raw) and unsafe link protocols are dropped: notes are
 * written by AI assistants and must not be able to run anything in this page.
 */

import type { Heading, List, ListItem, Paragraph, PhrasingContent, Root, RootContent } from "mdast";
import { type ComponentProps, memo } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { t, useT } from "./i18n/index.ts";
import { noteHref, onLinkClick } from "./router.ts";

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

/** Heading ids for the outline, and rule cards for lists under a rules heading. */
function remarkMemory() {
  return (tree: Root) => {
    const used = new Map<string, number>();
    let inRules = false;
    const visit = (nodes: RootContent[]) => {
      for (const node of nodes) {
        if (node.type === "heading") {
          const heading = node as Heading;
          const text = plain(heading);
          let id = slug(text);
          const seen = used.get(id) ?? 0;
          used.set(id, seen + 1);
          if (seen) id = `${id}-${seen + 1}`;
          heading.data = { ...heading.data, hProperties: { ...(heading.data?.hProperties ?? {}), id } };
          if (heading.depth <= 3) inRules = RULES_HEADING.test(text.trim());
        } else if (node.type === "list" && inRules) {
          const list = node as List;
          list.data = { ...list.data, hProperties: { className: ["rules"] } };
          for (const item of list.children as ListItem[]) {
            const first = item.children[0];
            if (first?.type === "paragraph") splitRuleTags(first);
          }
        }
      }
    };
    visit(tree.children);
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

const components = { a: Link, img: Image, table: Table };
const remarkPlugins = [remarkGfm, remarkMemory];

export const MarkdownView = memo(function MarkdownView({ content }: { content: string }) {
  useT(); // the rule tags and blocked-image notes are in the interface language
  return (
    <Markdown remarkPlugins={remarkPlugins} components={components}>
      {content}
    </Markdown>
  );
});

/** A note's first heading, without the Markdown. */
export function titleFromMarkdown(content: string): string | null {
  const match = /^#\s+(.+)$/m.exec(content);
  return match ? match[1]!.replace(/[*_`]/g, "").trim() : null;
}
