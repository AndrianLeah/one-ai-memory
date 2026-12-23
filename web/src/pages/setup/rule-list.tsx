/** The rules for every assistant: the suggested ones, to tick, and the owner's own, to write. */

import { Plus, X } from "lucide-react";
import { useState } from "react";
import { IconButton } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import type { Lang } from "../../i18n/translate.ts";
import { MAX_RULES, ownRule, type Rule, ruleText } from "./profile.ts";

export function RuleList({
  rules,
  memoryLang,
  answer,
  onChange,
}: {
  rules: Rule[];
  memoryLang: Lang;
  answer: Lang;
  onChange: (rules: Rule[]) => void;
}) {
  const t = useT();
  // The rule just added gets the focus (not the ones restored from the draft).
  const [added, setAdded] = useState<number | null>(null);
  const change = (id: number, patch: Partial<Rule>) => onChange(rules.map((rule) => (rule.id === id ? { ...rule, ...patch } : rule)));
  const addRule = () => {
    const rule = ownRule(rules);
    onChange([...rules, rule]);
    setAdded(rule.id);
  };
  return (
    <fieldset className="setup-rules">
      <legend className="setup-label">{t("setup.profile.rules")}</legend>
      <ul className="setup-rule-list" lang={memoryLang}>
        {rules.map((rule) =>
          rule.kind === "custom" ? (
            <li key={rule.id} className={`setup-rule setup-rule-own${rule.checked ? " is-on" : ""}`}>
              <input
                type="checkbox"
                className="setup-check"
                checked={rule.checked}
                onChange={(event) => change(rule.id, { checked: event.target.checked })}
                aria-label={rule.text || t("setup.profile.newRule")}
              />
              <input
                className="setup-rule-input"
                value={rule.text}
                onChange={(event) => change(rule.id, { text: event.target.value })}
                // Enter in a rule never sends the form, composed or not.
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.preventDefault();
                }}
                placeholder={t("setup.profile.newRule")}
                aria-label={t("setup.profile.newRule")}
                maxLength={300}
                autoFocus={rule.id === added}
              />
              <IconButton label={t("setup.profile.removeRule")} onClick={() => onChange(rules.filter((other) => other.id !== rule.id))}>
                <X size={15} />
              </IconButton>
            </li>
          ) : (
            <li key={rule.id}>
              <label className={`setup-rule${rule.checked ? " is-on" : ""}`}>
                <input type="checkbox" className="setup-check" checked={rule.checked} onChange={(event) => change(rule.id, { checked: event.target.checked })} />
                <span>{ruleText(rule, memoryLang, answer)}</span>
              </label>
            </li>
          ),
        )}
      </ul>
      {rules.length < MAX_RULES && (
        <button type="button" className="setup-rule-add" onClick={addRule}>
          <Plus size={16} aria-hidden />
          {t("setup.profile.addRule")}
        </button>
      )}
    </fieldset>
  );
}
