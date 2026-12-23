/** The latest changes in short: what was done, by whom and when. */

import type { Change } from "../../api/index.ts";
import { AssistantBadge, inkStyle } from "../../assistants.tsx";
import { useT } from "../../i18n/index.ts";
import { ago } from "../../time.ts";
import { whoOf } from "../../who.ts";

export function Writers({ commits }: { commits: Change[] }) {
  const you = useT()("app.you");
  return (
    <ul className="writers">
      {commits.map((change) => {
        const who = whoOf(change, you);
        return (
          <li key={change.sha} style={inkStyle(who, change.client)}>
            <AssistantBadge name={who} client={change.client} size={32} />
            <span>
              <span className="writer-subject">{change.subject}</span>
              <span className="writer-meta">
                {who} · {ago(change.date)}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
