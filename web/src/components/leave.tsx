/** Unsaved work: leaving it (a link, Back, Cancel, closing the tab) asks the owner first. */

import { type ReactNode, useEffect, useState } from "react";
import { useT } from "../i18n/index.ts";
import { guardLeaving } from "../router.ts";
import { Dialog } from "./dialog.tsx";
import { Button } from "./ui.tsx";

/** The work a page holds. */
interface Work {
  unsaved: () => boolean;
  /** Gives it up, before leaving: what stays on the page has nothing unsaved any more. */
  discard: () => void;
}

/**
 * While `work` has something unsaved, what would lose it (leaveFirst() and navigate(), in router.ts) asks in the
 * app's own dialog ("What you wrote in {title} isn't saved yet"); closing or reloading the tab gets the
 * browser's question, the only one it allows. `unsaved` is work.unsaved(), as the page was drawn with it.
 * Gives the dialog, for the page to draw.
 */
export function useLeaveGuard(work: Work, unsaved: boolean, title: string): ReactNode {
  const t = useT();
  const [pending, setPending] = useState<(() => void) | null>(null);

  useEffect(() => guardLeaving({ dirty: work.unsaved, ask: (leave) => setPending(() => leave) }), [work]);
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (work.unsaved()) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [work, unsaved]);

  const discard = () => {
    setPending(null);
    work.discard();
    pending?.();
  };

  return (
    <Dialog
      open={pending !== null}
      onClose={() => setPending(null)}
      title={t("app.leave.title")}
      footer={
        <>
          <Button kind="ghost" onClick={() => setPending(null)}>
            {t("app.leave.stay")}
          </Button>
          <Button kind="danger" onClick={discard}>
            {t("app.leave.discard")}
          </Button>
        </>
      }
    >
      <p>{t("app.leave.text", { title })}</p>
    </Dialog>
  );
}
