/** A proposal's card: what it shows, and what approving it asks for, which are the same. Pure: Node tests it. */

import type { Imported, PendingProposal, ProposalKind, Proposals } from "../../../src/api-types.ts";
import { tn } from "../i18n/translate.ts";

/** What the owner chose on the card. Everything else comes from the proposal as it was last read, so a refresh shows. */
export interface Choice {
  /** Change the rule it looks like instead of adding one, or the other way round. */
  kind: ProposalKind | null;
  /** Another section for a new line; null leaves the proposed one. */
  group: string | null;
  /** The owner's own words for the line; until then they follow the section. */
  wording: string | null;
}

export const NO_CHOICE: Choice = { kind: null, group: null, wording: null };

export interface ProposalView {
  kind: ProposalKind;
  /** The line it changes or removes. */
  match: PendingProposal["match"];
  /** That line is no longer in the note. */
  gone: boolean;
  /** Where a new line goes; null: in a section of its own, made with it. */
  group: string | null;
  /** The sections a new line can go in, with null for the one that would be made. */
  sections: Array<string | null>;
  /** The lines of that section now; `removed`: the one that goes away. */
  items: Array<{ n: number | null; text: string; removed: boolean }>;
  line: string;
  canApprove: boolean;
}

export function proposalView(proposal: PendingProposal, choice: Choice): ProposalView {
  const { groups } = proposal;
  const kind = choice.kind ?? proposal.kind;
  const match = kind === "add" ? null : proposal.kind === "add" ? proposal.similar : proposal.match;
  const group = groups.some((one) => one.path === choice.group) ? choice.group : proposal.group;
  const shown = groups.find((one) => one.path === (kind === "add" ? group : match?.path));
  const removed = match && shown ? shown.items.findIndex((item) => item.text === match.text) : -1;
  // With When / Why among the rules, the text alone in any other list or table.
  const line = choice.wording ?? (shown ? proposal.lines[shown.rules ? "rules" : "other"] : proposal.line);
  const gone = kind !== "add" && !match;
  return {
    kind,
    match,
    gone,
    group,
    sections: [...(proposal.group === null ? [null] : []), ...groups.map((one) => one.path)],
    items: (shown?.items ?? []).map((item, i) => ({ ...item, removed: i === removed })),
    line,
    canApprove: !gone && (kind === "remove" || line.trim().length >= 3),
  };
}

/** The body of POST /api/proposals/approve: the line that is shown, in the section that is shown. */
export const approvalOf = (proposal: PendingProposal, { kind, match, group, line }: ProposalView): Record<string, string> => ({
  id: proposal.id,
  kind,
  target: proposal.target,
  ...(kind !== "remove" && { rule: line.trim() }),
  ...(kind === "add" && group !== null && { group }),
  ...(match && { replaces: match.text, section: match.path }),
});

/** The page without a proposal that was decided: it goes at once, and can't be decided twice. */
export const withoutProposal = (data: Proposals, id: string): Proposals => ({ ...data, pending: data.pending.filter((proposal) => proposal.id !== id) });

/** What an import did, with what it left out. */
export const importedText = ({ added, duplicates, sensitive, skipped }: Imported): string =>
  [
    tn("app.import.added", added),
    duplicates && tn("app.import.duplicates", duplicates),
    sensitive && tn("app.import.sensitive", sensitive),
    skipped && tn("app.import.skipped", skipped),
  ]
    .filter(Boolean)
    .join(" · ");
