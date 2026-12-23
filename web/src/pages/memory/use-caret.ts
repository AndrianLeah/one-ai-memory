/** Where the owner is typing in a form that moves: a rule's form goes where its rule is by now, and is drawn anew there. */

import { type RefObject, useLayoutEffect } from "react";

export interface Caret {
  /** The number of the form (web/src/memory/writing.ts). */
  form: number;
  /** Which of its fields has the focus, Save among them; -1 when none does. */
  field: number;
  start: number | null;
  end: number | null;
}

/** A form that opens starts in its first field; one that moved goes on where it was, and takes no focus it didn't have. `caret` outlives the form. */
export function useCaret(form: RefObject<HTMLFormElement | null>, id: number, caret: RefObject<Caret | null>): void {
  useLayoutEffect(() => {
    const fields = [...form.current!.querySelectorAll<HTMLInputElement>("textarea, input, [type=submit]")];
    const before = caret.current?.form === id ? caret.current : null;
    const field = fields[before?.field ?? 0];
    field?.focus({ preventScroll: before !== null });
    if (before && before.start !== null) field?.setSelectionRange(before.start, before.end);
    return () => {
      const at = fields.findIndex((one) => one === document.activeElement);
      caret.current = { form: id, field: at, start: fields[at]?.selectionStart ?? null, end: fields[at]?.selectionEnd ?? null };
    };
  }, [form, id, caret]);
}
