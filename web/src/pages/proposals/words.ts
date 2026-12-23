/** The words the card, the row and the lists of the Proposals page share. */

import { CONTEXT_FILE } from "../../../../src/layouts.ts";
import type { ProposalKind } from "../../api/index.ts";
import { t } from "../../i18n/index.ts";
import { shortDate } from "../../time.ts";

/** A proposal's day. An assistant writes it in the file, so it may be any text; noon keeps a day the same day in every zone. */
export const proposalDate = (date: string) => (/^\d{4}-\d{2}-\d{2}$/.test(date) ? shortDate(`${date}T12:00:00`) : date);

/** What an assistant asks for: a rule for every assistant (context.md) reads differently from a line of another note. */
export function actionOf(kind: ProposalKind, target: string): string {
  const global = target === CONTEXT_FILE;
  if (kind === "change") return global ? t("app.proposals.proposesChangeGlobal") : t("app.proposals.proposesChangeFor", { target });
  if (kind === "remove") return global ? t("app.proposals.proposesRemoveGlobal") : t("app.proposals.proposesRemoveFor", { target });
  return global ? t("app.proposals.proposesGlobal") : t("app.proposals.proposesFor", { target });
}
