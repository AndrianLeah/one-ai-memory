/** Small React hooks shared by the pages. */

import { type RefObject, useEffect, useState } from "react";
import { t } from "./i18n/index.ts";
import { toast } from "./toast.ts";

/**
 * Copies a text to the clipboard; `copied` stays true for two seconds after. When the browser refuses,
 * what is on screen (`shown`) is selected instead, and a message says to copy it by hand.
 */
export function useCopy(shown: RefObject<HTMLElement | null>): { copied: boolean; copy: (text: string) => Promise<void> } {
  const [copiedAt, setCopiedAt] = useState(0);
  useEffect(() => {
    if (!copiedAt) return;
    const timer = setTimeout(() => setCopiedAt(0), 2000);
    return () => clearTimeout(timer);
  }, [copiedAt]);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAt(Date.now());
    } catch {
      if (shown.current) window.getSelection()?.selectAllChildren(shown.current);
      toast(t("connect.copyFailed"), "danger");
    }
  };
  return { copied: copiedAt > 0, copy };
}
