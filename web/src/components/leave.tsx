/** Unsaved work: leaving it (a link, Back, Cancel, closing the tab) asks the owner first. */

import { type ReactNode, useEffect, useRef, useState } from "react";
import { useT } from "../i18n/index.ts";
import { guardLeaving } from "../router.ts";
import { Button, Dialog } from "./ui.tsx";

/**
 * While `dirty`, leaving the page asks in the app's own dialog ("What you wrote in {title} isn't
 * saved yet"); closing or reloading the tab gets the browser's question, the only one it allows.
 * `ask(leave)` does the same for the page's own Cancel; `release()` lets the page leave on purpose
 * (after deleting, say) without asking; `dialog` goes in the page.
 */
export function useLeaveGuard(dirty: boolean, title: string): { ask: (leave: () => void) => void; release: () => void; dialog: ReactNode } {
  const t = useT();
  const [pending, setPending] = useState<(() => void) | null>(null);
  const state = useRef({ dirty, released: false });
  state.current.dirty = dirty;
  const holding = () => state.current.dirty && !state.current.released;

  useEffect(() => guardLeaving({ dirty: holding, ask: (leave) => setPending(() => leave) }), []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (holding()) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const release = () => {
    state.current.released = true;
  };
  const ask = (leave: () => void) => (holding() ? setPending(() => leave) : leave());
  const discard = () => {
    const leave = pending;
    release();
    setPending(null);
    leave?.();
  };

  const dialog = (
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
  return { ask, release, dialog };
}
