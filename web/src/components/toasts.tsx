/** The short messages at the bottom of the page (toast() in web/src/toast.ts), and where they show while a dialog is open. */

import { useEffect, useSyncExternalStore } from "react";
import { dialogToasts, dismissToast, openDialog, pageToasts, subscribeToToasts, type Toast } from "../toast.ts";
import { CloseButton } from "./ui.tsx";

/**
 * For the page. Its live region stays there while a dialog is open, empty: one that comes back with a
 * message already in it may not be read out.
 */
export function Toasts() {
  return <ToastList toasts={useSyncExternalStore(subscribeToToasts, pageToasts, pageToasts)} />;
}

/**
 * For a dialog: an open one makes the rest of the page dim and out of reach, for the mouse and for
 * screen readers alike, so the messages show inside it (inside the one on top, when there are two).
 */
export function DialogToasts({ dialog }: { dialog: string }) {
  useEffect(() => openDialog(dialog), [dialog]);
  const own = () => dialogToasts(dialog);
  const toasts = useSyncExternalStore(subscribeToToasts, own, own);
  return toasts && <ToastList toasts={toasts} />;
}

function ToastList({ toasts }: { toasts: readonly Toast[] }) {
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((item) => (
        <div key={item.id} className={`toast toast-${item.tone}`}>
          <span className="toast-message">{item.message}</span>
          {item.action && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                dismissToast(item.id);
                item.action!.run();
              }}
            >
              {item.action.label}
            </button>
          )}
          {item.tone === "danger" && <CloseButton className="toast-close" onClick={() => dismissToast(item.id)} />}
        </div>
      ))}
    </div>
  );
}
