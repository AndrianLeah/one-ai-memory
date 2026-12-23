/** The short messages at the bottom of the page: what there is to show (drawn by Toasts in components/toasts.tsx). */

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface Toast {
  id: number;
  message: string;
  tone: "neutral" | "success" | "danger";
  action?: ToastAction;
}

let toasts: readonly Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

const show = (next: readonly Toast[]) => {
  toasts = next;
  for (const listener of listeners) listener();
};

export const currentToasts = (): readonly Toast[] => toasts;

const NONE: readonly Toast[] = [];

/** The dialogs open now, the one on top last. */
let dialogs: readonly string[] = [];

/** What the page shows: nothing while a dialog is open, which shows them itself. */
export const pageToasts = (): readonly Toast[] => (dialogs.length ? NONE : toasts);
/** What a dialog shows: the messages if it is the one on top, else nothing at all. */
export const dialogToasts = (dialog: string): readonly Toast[] | null => (dialogs.at(-1) === dialog ? toasts : null);

/** Says that a dialog is open; what it returns says that it has closed. */
export function openDialog(dialog: string): () => void {
  dialogs = [...dialogs, dialog];
  show(toasts);
  return () => {
    dialogs = dialogs.filter((id) => id !== dialog);
    show(toasts);
  };
}

export function subscribeToToasts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const dismissToast = (id: number): void => show(toasts.filter((toast) => toast.id !== id));

/**
 * A short message at the bottom. An error stays until the owner closes it (it may need reading
 * twice); one with an action ("Undo") stays long enough to reach it; the others go by themselves.
 * What it returns takes the message back, when it is true no more.
 */
export function toast(message: string, tone: Toast["tone"] = "neutral", action?: ToastAction): () => void {
  const id = nextId++;
  show([...toasts, { id, message, tone, action }]);
  const dismiss = () => dismissToast(id);
  if (tone !== "danger") setTimeout(dismiss, action ? 8000 : 3500);
  return dismiss;
}
