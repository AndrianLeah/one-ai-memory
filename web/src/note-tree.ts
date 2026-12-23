/**
 * Reads a note before it is drawn: heading ids, rule cards, the summary on top of a project, and where
 * its links lead. No JSX and no browser, so Node can test it; markdown.tsx draws what this marks.
 */

import type { Heading, List, ListItem, Paragraph, PhrasingContent, Root, RootContent } from "mdast";
import { resolveLink } from "../../src/links.ts";
import { ruleGroups, type Section, sectionsOf } from "../../src/sections.ts";
import { clip, slug, stripMarkup } from "../../src/text.ts";
import { isDecisionsHeading, isNextStepsHeading, isStatusHeading, splitScope } from "../../src/vocabulary.ts";
import { t } from "./i18n/translate.ts";
import { decoded, noteHref } from "./route.ts";

/** The words of a piece of a note (as Markdown or as HTML nodes), without its formatting. */
export function plain(node: object): string {
  const { value, children = [] } = node as { value?: unknown; children?: object[] };
  return typeof value === "string" ? value : children.map(plain).join("");
}

/** The id of a heading in the page: a link to "#next-steps" finds it too. */
const headingId = (title: string) => `s-${slug(title)}`;

/** A note's first heading, without the Markdown. */
export function titleFromMarkdown(content: string): string | null {
  const match = /^#\s+(.+)$/m.exec(content);
  return match ? stripMarkup(match[1]!).trim() : null;
}

/**
 * Where a link written in the note `from` goes in the interface: another note, or a heading. Null for any
 * other link. The address arrives encoded; `paths` are the notes there are, as the server resolves links.
 */
export function noteLink(href: string, from: string, paths: ReadonlySet<string>): string | null {
  const match = /^(?![a-z][a-z0-9+.-]*:|\/\/)([^?#]+\.md)?(#.*)?$/i.exec(href);
  if (!match || !href) return null;
  const [, note, hash = ""] = match;
  const heading = hash.length > 1 ? `#${headingId(decoded(hash.slice(1)))}` : hash;
  return note ? noteHref(resolveLink(from, note, paths)) + heading : heading;
}

// ---- rules ------------------------------------------------------------------------------------

/** "Use pnpm. When: building. Why: the lockfile." → the text, then one tag for when and one for why. */
function splitRuleTags(paragraph: Paragraph): void {
  const children = paragraph.children;
  for (const [i, child] of children.entries()) {
    if (child.type !== "text") continue;
    const text = child.value.normalize("NFC");
    const { rule } = splitScope(text);
    if (rule === text) continue;
    const { scopes } = splitScope(text.slice(rule.length) + children.slice(i + 1).map(plain).join(""));
    const tags = {
      type: "ruleTags",
      data: { hName: "span", hProperties: { className: ["rule-tags"] } },
      children: scopes.map(({ field, value }) => ({
        type: "ruleTag",
        data: { hName: "span", hProperties: { className: ["tag"] } },
        children: [{ type: "text", value: t(field === "when" ? "app.markdown.when" : "app.markdown.why", { value }) }],
      })),
    } as unknown as PhrasingContent;
    paragraph.children = [...children.slice(0, i), ...(rule ? [{ type: "text" as const, value: rule }] : []), tags];
    return;
  }
}

// ---- the summary ------------------------------------------------------------------------------

const DATED = /^(\d{4}-\d{2}-\d{2})\s*[:·-]\s*/;

export interface Brief {
  status: string | null;
  /** Open next steps, with their 0-based line in the note (to tick them). */
  tasks: Array<{ line: number; text: string }>;
  decision: { date: string | null; text: string } | null;
}

/** The line (0-based) of the note a piece of it starts on. */
const lineOf = (node: List | ListItem) => (node.position?.start.line ?? 1) - 1;
/** An item's own words, without the lists inside it. */
const itemText = (item: ListItem) => item.children.filter((child) => child.type !== "list").map(plain).join("").trim();
const itemsOf = (body: RootContent[]) => body.flatMap((node) => (node.type === "list" ? node.children : []));

/**
 * A note whose Status and Next steps come after other sections (rules, traps…) gets a
 * summary of them right under its title: what a session needs to pick up the work.
 */
function briefOf(tree: Root): { brief: Brief; at: number } | null {
  const nodes = tree.children;
  const sections = nodes.flatMap((node, i) => (node.type === "heading" && node.depth === 2 ? [i] : []));
  const sectionOf = (named: (title: string) => boolean) => {
    const start = sections.find((i) => named(plain(nodes[i]!).trim()));
    if (start === undefined) return null;
    return { start, body: nodes.slice(start + 1, sections.find((i) => i > start) ?? nodes.length) };
  };
  const status = sectionOf(isStatusHeading);
  const next = sectionOf(isNextStepsHeading);
  if (!status && !next) return null;
  if (sections[0] === status?.start || sections[0] === next?.start) return null; // already at the top
  const first = status?.body.find((node) => node.type === "paragraph" || node.type === "list");
  const statusText = first ? plain(first.type === "list" ? (first.children[0] ?? first) : first).replace(DATED, "").trim() : "";
  const tasks = itemsOf(next?.body ?? [])
    .filter((item) => item.checked === false)
    .map((item) => ({ line: lineOf(item), text: itemText(item) }));
  if (!statusText && !tasks.length) return null;
  const decisions = itemsOf(sectionOf(isDecisionsHeading)?.body ?? []).map((item) => {
    const text = plain(item).trim();
    return { date: DATED.exec(text)?.[1] ?? null, text: text.replace(DATED, "") };
  });
  const latest = decisions.reduce<Brief["decision"]>((best, decision) => (!best || (decision.date ?? "") >= (best.date ?? "") ? decision : best), null);
  return { brief: { status: clip(statusText, 260) || null, tasks, decision: latest }, at: sections[0]! };
}

// ---- the plugin -------------------------------------------------------------------------------

/**
 * A remark plugin: heading ids for the outline and the links, the summary, and rule cards for the lists
 * under a rules heading. Which lines are rules, their numbers and the names of their groups are what the
 * server says (sectionsOf): a form and a request name them alike. A group's name (data-group) is on one
 * list, the one its new rule goes after: its last.
 */
export function remarkMemory() {
  return (tree: Root, file: { toString(): string }) => {
    const summary = briefOf(tree);
    if (summary) {
      tree.children.splice(summary.at, 0, {
        type: "noteBrief",
        data: { hName: "aside", hProperties: { className: ["note-brief"], dataBrief: JSON.stringify(summary.brief) } },
      } as unknown as RootContent);
    }
    const used = new Map<string, number>();
    const sections = sectionsOf(String(file));
    const numbers = new Map(sections.flatMap((section) => section.items.map((item) => [item.start, item.n])));
    const lastList = new Map<Section, List>();
    for (const node of tree.children) {
      if (node.type === "heading") {
        const id = headingId(plain(node));
        const seen = (used.get(id) ?? 0) + 1;
        used.set(id, seen);
        withProperties(node, { id: seen > 1 ? `${id}-${seen}` : id });
      } else if (node.type === "list") {
        const section = sections.findLast(({ line }) => line < lineOf(node));
        if (!section?.rules) continue;
        withProperties(node, { className: ["rules"] });
        lastList.set(section, node);
        for (const item of node.children) {
          const n = numbers.get(lineOf(item)) ?? null;
          if (n !== null) withProperties(item, { dataN: String(n), dataRule: "" });
          const first = item.children[0];
          if (first?.type === "paragraph") splitRuleTags(first);
        }
      }
    }
    for (const section of ruleGroups(sections)) {
      const list = lastList.get(section);
      if (list) withProperties(list, { dataGroup: section.path });
    }
  };
}

/** Attributes for the element a node becomes. */
function withProperties(node: Heading | List | ListItem, properties: Record<string, unknown>): void {
  const data = node.data as { hProperties?: Record<string, unknown> } | undefined;
  node.data = { ...data, hProperties: { ...data?.hProperties, ...properties } } as typeof node.data;
}
