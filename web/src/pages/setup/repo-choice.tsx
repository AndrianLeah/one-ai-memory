/** Several private repositories: the owner picks the memory's. */

import { useId, useState } from "react";
import { Button } from "../../components/ui.tsx";
import { tn, useT } from "../../i18n/index.ts";
import type { Wizard } from "./steps.ts";

export function RepoChoice({
  status,
  busy,
  disabled,
  onChoose,
}: {
  status: Wizard;
  busy: boolean;
  /** Another button of the step is working. */
  disabled: boolean;
  onChoose: (repo: string) => void;
}) {
  const t = useT();
  const id = useId();
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <section className="setup-choice">
      <h3 id={`${id}-title`}>{t("setup.repo.choose.title")}</h3>
      <p>{t("setup.repo.choose.text")}</p>
      <div className="setup-options" role="radiogroup" aria-labelledby={`${id}-title`}>
        {status.repoCandidates.map((repo) => (
          <label key={repo} className={`setup-option${picked === repo ? " is-on" : ""}`}>
            <input type="radio" className="setup-radio" name={`${id}-repo`} value={repo} checked={picked === repo} onChange={() => setPicked(repo)} />
            <span className="mono">{repo}</span>
          </label>
        ))}
      </div>
      {status.publicRepos.length > 0 && <p className="setup-choice-note">{tn("setup.repo.choose.public", status.publicRepos.length)}</p>}
      <div>
        <Button kind="primary" disabled={!picked || disabled} busy={busy} onClick={() => picked && onChoose(picked)}>
          {t("setup.repo.choose.button")}
        </Button>
      </div>
    </section>
  );
}
