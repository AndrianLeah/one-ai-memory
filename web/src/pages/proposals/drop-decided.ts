import { changeCached } from "../../api/index.ts";
import { withoutProposal } from "../../memory/proposal.ts";

/** A decided proposal goes at once, not when the page is next read: until then it could be decided again. */
export function dropDecided(id: string): void {
  changeCached("GET /api/proposals", undefined, (data) => withoutProposal(data, id));
}
