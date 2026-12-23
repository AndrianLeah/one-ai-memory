/** Proposals: what the assistants suggest, and what the owner decides on each. */

import type { PendingProposal, ProposalKind } from "../api-types.ts";
import { describeCommit } from "../commits.ts";
import { ConflictError, HttpError } from "../errors.ts";
import { findSecret } from "../guard.ts";
import { importLines } from "../health.ts";
import { text } from "../http.ts";
import { t } from "../i18n.ts";
import { CONTEXT_FILE, type Lang } from "../layouts.ts";
import {
  decisionOf,
  decisionSubject,
  formatRule,
  type Proposal,
  parseProposals,
  proposalTarget,
  REASON_TRAILER,
  reasonOf,
  removeProposal,
} from "../proposals.ts";
import {
  alreadySays,
  defaultGroup,
  findItem,
  groupsOf,
  insertLine,
  type Item,
  itemWithText,
  linesUnder,
  removeItem,
  replaceItem,
  rulesSectionTitle,
  sectionByName,
  sectionsOf,
  similarRule,
} from "../sections.ts";
import type { GitHubStore, MemoryFile } from "../store.ts";
import { oneLine, singleLine } from "../text.ts";
import { type Handlers, pathIn, ruleLine, type WebRequest } from "./request.ts";

/** How often a decision starts again when an assistant adds a proposal in between. */
const ATTEMPTS = 3;

/** A proposal as the page shows it: where it would land, next to what is there now. */
function pendingOf(proposal: Proposal, files: Record<string, MemoryFile>, lang: Lang): PendingProposal {
  const target = proposalTarget(proposal.target, Object.keys(files)).path;
  const content = files[target]?.content ?? "";
  // A change or removal shows the line it touches; an addition, the group it goes in.
  const match = proposal.replaces ? findItem(content, proposal.replaces, proposal.group) : null;
  const named = proposal.group ? sectionByName(sectionsOf(content), proposal.group) : null;
  // When / Why only for a line that lands among the rules; the owner may pick another section.
  const lines = { rules: formatRule(proposal, lang, true), other: formatRule(proposal, lang, false) };
  const rules = proposal.kind === "add" ? (named?.rules ?? true) : match ? match.n !== null : true;
  return {
    ...proposal,
    target,
    section: rulesSectionTitle(target, lang),
    line: rules ? lines.rules : lines.other,
    lines,
    groups: groupsOf(content, proposal.group),
    group: named?.path ?? defaultGroup(content),
    match: match && { path: match.path, n: match.n, text: match.text, under: linesUnder(content, match) },
    similar: proposal.kind === "add" ? similarRule(content, proposal.rule) : null,
  };
}

/** What approving a proposal does to its note. */
interface Approval {
  content: string;
  line: string;
  subject: string;
  trailer: string | null;
}

async function approvalOf(web: WebRequest, body: Record<string, unknown>, proposal: Proposal, kind: ProposalKind, target: string, content: string, lang: Lang): Promise<Approval> {
  const group = text(body.group) || proposal.group;
  // The line the owner saw in the preview, exactly; else the one the proposal names.
  const wanted = text(body.replaces);
  let item: Item | null = null;
  if (kind !== "add") {
    const named = findItem(content, proposal.replaces ?? "", proposal.group);
    const section = text(body.section) || (named?.text === wanted ? named.path : null);
    item = wanted ? itemWithText(content, wanted, section) : named;
    if (!item) throw new HttpError(409, "ruleGone");
  }
  // When / Why only for a line that lands among the rules.
  const rules = item ? item.n !== null : ((group ? sectionByName(sectionsOf(content), group) : null)?.rules ?? true);
  const wording = text(body.rule) || formatRule(proposal, lang, rules);
  if (item && kind === "remove") {
    return { content: removeItem(content, item), line: singleLine(wording), subject: `${t(lang, "ruleRemoved")}: ${oneLine(item.text, 80)}`, trailer: null };
  }
  const line = ruleLine(wording);
  if (line.length < 3) throw new HttpError(400, "ruleEmpty");
  const trailer = await web.sensitive([line], body.allowSensitive);
  return item
    ? { content: replaceItem(content, item, line), line, subject: `${t(lang, "ruleChanged")}: ${oneLine(line, 80)}`, trailer }
    : { content: insertLine(content, target, line, group, lang), line, subject: `${t(lang, "newRule")}: ${oneLine(line, 80)}`, trailer };
}

/** Takes a proposal out of the waiting ones and writes it down with `decide`; again when an assistant added one in between. */
async function decide<T>(
  store: GitHubStore,
  file: string,
  id: string,
  decision: (found: { proposal: Proposal; content: string; version: string }) => Promise<T>,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const current = await store.read(file);
    const found = current ? await removeProposal(current.content, id) : null;
    if (!current || !found) throw new HttpError(409, "proposalChanged");
    try {
      return await decision({ ...found, version: current.version });
    } catch (error) {
      if (!(error instanceof ConflictError) || attempt >= ATTEMPTS) throw error;
      store.invalidate();
    }
  }
}

const isKind = (value: unknown): value is ProposalKind => value === "add" || value === "change" || value === "remove";

export const proposalRoutes = {
  "GET /api/proposals": async ({ memory }) => {
    const [store, { proposals: proposalsFile, lang }] = await Promise.all([memory.store(), memory.layout()]);
    const { files } = await store.snapshot();
    const file = files[proposalsFile];
    const context = files[CONTEXT_FILE];
    return {
      proposalsFile,
      pending: file ? (await parseProposals(file.content)).map((proposal) => pendingOf(proposal, files, lang)) : [],
      decided: (await store.history(proposalsFile, 100)).flatMap((commit) => {
        const change = describeCommit(commit);
        const decision = decisionOf(change.subject);
        return decision ? [{ ...change, ...decision, reason: reasonOf(commit.message) }] : [];
      }),
      globalGroups: context ? groupsOf(context.content).filter((group) => group.rules) : [],
    };
  },

  /** The rule goes into its note and the proposal leaves the waiting ones, in one commit: neither ever happens alone. */
  "POST /api/proposals/approve": async (web) => {
    const body = await web.body();
    const [store, { proposals: proposalsFile, lang }] = await Promise.all([web.memory.store(), web.memory.layout()]);
    return decide(store, proposalsFile, text(body.id), async ({ proposal, content: remaining, version }) => {
      const { files } = await store.snapshot();
      const target = text(body.target) ? await pathIn(store, body.target) : proposalTarget(proposal.target, Object.keys(files)).path;
      if (target === proposalsFile) throw new HttpError(400, "ruleInProposals");
      // The owner may turn an addition into a change ("change rule 4 instead"), or a change into an addition.
      const kind = isKind(body.kind) ? body.kind : proposal.kind;
      const note = files[target];
      const { content, line, subject, trailer } = await approvalOf(web, body, proposal, kind, target, note?.content ?? "", lang);
      const decided = decisionSubject(lang, "approved", kind === "remove" ? proposal.rule : line);
      await store.commitFiles(
        [
          { path: target, content, version: note?.version },
          { path: proposalsFile, content: remaining, version },
        ],
        web.commit(decided, trailer, subject),
      );
      return { target, line, kind };
    });
  },

  "POST /api/proposals/discard": async (web) => {
    const body = await web.body();
    const [store, { proposals: proposalsFile, lang }] = await Promise.all([web.memory.store(), web.memory.layout()]);
    const reason = oneLine(text(body.reason), 200);
    if (reason) await web.sensitive([reason]);
    return decide(store, proposalsFile, text(body.id), async ({ proposal, content, version }) => {
      const subject = decisionSubject(lang, "discarded", proposal.rule || "—");
      await store.put(proposalsFile, content, { version, ...web.commit(subject, reason && `${REASON_TRAILER}${reason}`) });
      return { discarded: proposal.id };
    });
  },

  /**
   * Memories pasted from another assistant, one per line, become proposals for context.md: the owner
   * files, rewords or discards each on the Proposals page. Lines context.md already says, and lines
   * that look like secrets, are left out.
   */
  "POST /api/import": async (web) => {
    const body = await web.body();
    const source = oneLine(text(body.source), 40) || "?";
    const { lines, skipped } = importLines(text(body.text));
    if (!lines.length) throw new HttpError(400, "importEmpty");
    const [store, layout] = await Promise.all([web.memory.store(), web.memory.layout()]);
    const context = (await store.read(CONTEXT_FILE))?.content ?? "";
    const safe = lines.filter((line) => !findSecret(line));
    const kept = safe.filter((line) => !alreadySays(context, line));
    if (kept.length) {
      const { labels, colon } = layout;
      const date = new Date().toISOString().slice(0, 10);
      const entries = kept.map(
        (line) => `### ${date} · Import (${source})\n\n- ${labels.rule}${colon}${line}\n- ${labels.target}${colon}\`${CONTEXT_FILE}\``,
      );
      await store.append(layout.proposals, entries.join("\n\n"), web.commit(`${t(layout.lang, "imported")}: ${kept.length} · ${source}`));
    }
    return { added: kept.length, duplicates: safe.length - kept.length, sensitive: lines.length - safe.length, skipped };
  },
} satisfies Partial<Handlers>;
