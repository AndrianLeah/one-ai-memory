/** The interface's dialogs: the browser's own <dialog>, so the focus stays inside and the page behind is out of reach. */

import { type ReactNode, useEffect, useId, useReducer, useRef } from "react";
import { DialogToasts } from "./toasts.tsx";
import { CloseButton } from "./ui.tsx";

/**
 * A modal dialog. Esc, its close button and a click beside it call `onClose`. While `busy`, nothing
 * closes it: a request that can't be called back is on its way, and its answer shows here.
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  wide = false,
  busy = false,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const titleId = `${id}title`;
  const [closed, sayClosed] = useReducer((times: number) => times + 1, 0);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open, closed]);

  const close = () => {
    if (!busy) onClose();
  };
  // A press that begins inside and ends beside the dialog (selecting its text) is a click on it too.
  const pressedBeside = useRef(false);

  return (
    <dialog
      ref={ref}
      className={`dialog${wide ? " dialog-wide" : ""}`}
      aria-labelledby={titleId}
      closedby={busy ? "none" : undefined}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      // A page can stop the first Esc only: at the second the browser closes the dialog by itself.
      // The owner of the dialog decides then too, and if it stays open it opens again.
      onClose={() => {
        if (!open || ref.current?.open) return;
        close();
        sayClosed();
      }}
      onPointerDown={(event) => {
        pressedBeside.current = event.target === ref.current;
      }}
      onClick={(event) => {
        if (pressedBeside.current && event.target === ref.current) close();
      }}
    >
      {open && (
        <>
          <div className="dialog-body">
            {/* Every dialog can be closed by touch too: phones have no Esc key. */}
            <div className="dialog-head">
              <h2 className="dialog-title" id={titleId}>
                {title}
              </h2>
              <CloseButton onClick={close} />
            </div>
            {children}
            {footer && <div className="dialog-footer">{footer}</div>}
          </div>
          <DialogToasts dialog={id} />
        </>
      )}
    </dialog>
  );
}
