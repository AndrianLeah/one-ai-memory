/** The list of the four steps beside the wizard's card. */

import { useT } from "../../i18n/index.ts";
import { Mark } from "./pieces.tsx";
import { railOf, type Wizard } from "./steps.ts";

export function Rail({ status }: { status: Wizard }) {
  const t = useT();
  return (
    <aside className="setup-rail">
      <h1 className="setup-rail-title">{t("setup.rail.title")}</h1>
      <p className="setup-rail-lede">{t("setup.rail.lede")}</p>
      <ol className="setup-steps" aria-label={t("setup.rail.steps")}>
        {railOf(status).map(({ n, state, name, sub }) => (
          <li key={n} className={`setup-step is-${state}`} aria-current={state === "current" ? "step" : undefined}>
            <Mark n={n} done={state === "done"} />
            <span className="setup-step-text">
              <span className="setup-step-name">
                {t(name)}
                {state === "done" && <span className="sr-only"> {t("setup.rail.done")}</span>}
              </span>
              <span className="setup-step-sub">{t(sub.key, sub.values)}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="setup-rail-note">{t("setup.rail.note")}</p>
    </aside>
  );
}
