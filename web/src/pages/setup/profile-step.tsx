/** Step 3: the owner introduces themself, or skips it. */

import { type FormEvent, useEffect, useId, useState } from "react";
import { request, type Resource, type SetupStatus } from "../../api/index.ts";
import { Button, ErrorNote, Select } from "../../components/ui.tsx";
import { type Lang, LANGUAGE_OPTIONS, loadLanguage, textIn, useLang, useT } from "../../i18n/index.ts";
import { answerNameIn, chosenRules, INITIAL_RULES, type Rule } from "./profile.ts";
import { StepHead } from "./pieces.tsx";
import { RuleList } from "./rule-list.tsx";
import type { Wizard } from "./steps.ts";
import { useStepAction } from "./use-step-action.ts";

/** What has been typed, kept should the wizard go back a step and return here: the form doesn't start from empty. */
let profileDraft: { name: string; work: string; answer: Lang; rules: Rule[] } | null = null;

export function ProfileStep({ status, reload }: { status: Wizard; reload: Resource<SetupStatus>["reload"] }) {
  const t = useT();
  const lang = useLang();
  const id = useId();
  const action = useStepAction();
  const memoryLang: Lang = status.lang ?? lang;
  // The memory's language may not be the interface's: its texts load first.
  const [, setLoaded] = useState(0);
  useEffect(() => {
    void loadLanguage(memoryLang).then(() => setLoaded((n) => n + 1), () => undefined);
  }, [memoryLang]);
  const [name, setName] = useState(profileDraft?.name ?? "");
  const [work, setWork] = useState(profileDraft?.work ?? "");
  const [answer, setAnswer] = useState<Lang>(() => profileDraft?.answer ?? lang);
  const [rules, setRules] = useState<Rule[]>(profileDraft?.rules ?? INITIAL_RULES);

  useEffect(() => {
    profileDraft = { name, work, answer, rules };
  }, [name, work, answer, rules]);

  const send = (button: string, body: Record<string, unknown>) =>
    void action.run(button, async () => {
      await request("POST /api/setup/profile", { body });
      await reload();
    });
  const save = (event: FormEvent) => {
    event.preventDefault();
    send("save", { name: name.trim(), work: work.trim(), answerLanguage: answerNameIn(memoryLang, answer), rules: chosenRules(rules, memoryLang, answer) });
  };

  return (
    <>
      <StepHead n={3} title={t("setup.profile.title")} lede={t("setup.profile.lede")} />
      <form className="setup-form" onSubmit={save}>
        <div className="setup-fields">
          <label className="setup-field" htmlFor={`${id}-name`}>
            <span className="setup-label">{t("setup.profile.name")}</span>
            <input
              id={`${id}-name`}
              className="input setup-input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t("setup.profile.namePlaceholder")}
              autoComplete="name"
              maxLength={80}
            />
          </label>
          <label className="setup-field" htmlFor={`${id}-answer`}>
            <span className="setup-label">{t("setup.profile.answerLanguage")}</span>
            <Select<Lang> id={`${id}-answer`} value={answer} onChange={setAnswer} options={LANGUAGE_OPTIONS} />
          </label>
          <label className="setup-field setup-field-wide" htmlFor={`${id}-work`}>
            <span className="setup-label">{t("setup.profile.work")}</span>
            <input
              id={`${id}-work`}
              className="input setup-input"
              value={work}
              onChange={(event) => setWork(event.target.value)}
              placeholder={t("setup.profile.workPlaceholder")}
              maxLength={160}
            />
          </label>
        </div>

        <RuleList rules={rules} memoryLang={memoryLang} answer={answer} onChange={setRules} />

        {action.error && <ErrorNote error={action.error} />}

        <div className="setup-foot">
          <p className="setup-hint">{t("setup.profile.later", { note: textIn(memoryLang, "setup.memory.aboutMe") })}</p>
          <div className="setup-actions">
            <Button kind="ghost" busy={action.busy === "skip"} disabled={!!action.busy} onClick={() => send("skip", { skip: true })}>
              {t("setup.profile.skip")}
            </Button>
            <Button kind="primary" type="submit" busy={action.busy === "save"} disabled={!!action.busy}>
              {t("setup.profile.continue")}
            </Button>
          </div>
        </div>
      </form>
    </>
  );
}
