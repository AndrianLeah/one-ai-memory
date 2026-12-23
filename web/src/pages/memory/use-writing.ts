/** What is being written on a note's page (web/src/memory/writing.ts), told what happens to the page and to the note. */

import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import type { Lang } from "../../../../src/layouts.ts";
import { ruleWithScope } from "../../../../src/sections.ts";
import { ApiError, type MemoryFile, type Resource } from "../../api/index.ts";
import { useT } from "../../i18n/index.ts";
import { createWriting, type Form, type Writing } from "../../memory/writing.ts";
import { toast } from "../../toast.ts";

/** `edit`: opens straight in the editor. `lang`: the memory's. */
export function useWriting(path: string, note: Resource<MemoryFile>, { edit, lang }: { edit: boolean; lang: Lang }): { writing: Writing; form: Form | null; unsaved: boolean } {
  const t = useT();
  const { data, error } = note;
  const [writing] = useState(() => {
    const made = createWriting({ path, edit });
    if (data) made.read(data, lang);
    return made;
  });
  // Before the page is shown: a form that opens with the note doesn't flash the note first.
  useLayoutEffect(() => {
    if (data) writing.read(data, lang);
  }, [writing, data, lang]);
  useEffect(() => writing.enter(), [writing]);
  useEffect(() => {
    if (!error || (error instanceof ApiError && error.signedOut)) return;
    const rule = writing.unread();
    if (rule) toast(t("app.leave.kept", { path, text: ruleWithScope(rule, lang) }), "danger");
  }, [writing, error, path, lang, t]);

  return {
    writing,
    form: useSyncExternalStore(writing.subscribe, writing.form, writing.form),
    unsaved: useSyncExternalStore(writing.subscribe, writing.unsaved, writing.unsaved),
  };
}
