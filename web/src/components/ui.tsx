/** Small building blocks shared by every page. */

import { type ButtonHTMLAttributes, Fragment, type KeyboardEvent, type ReactNode, type RefObject, useEffect, useRef, useSyncExternalStore } from "react";
import { ChevronDown, X } from "lucide-react";
import { useT } from "../i18n/index.ts";

type ButtonKind = "primary" | "secondary" | "ghost" | "danger";

export function Button({
  kind = "secondary",
  busy = false,
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: ButtonKind; busy?: boolean }) {
  return (
    <button type="button" {...props} className={`btn btn-${kind} ${className}`} disabled={props.disabled || busy} aria-busy={busy || undefined}>
      {children}
    </button>
  );
}

/**
 * Closes an open disclosure (a small menu under a button) on a click outside `root`, when
 * the focus moves outside it (Tab), or on Escape, which puts the focus back on its button:
 * the panel's own buttons go away with it.
 */
export function useDismiss(open: boolean, close: () => void, root: RefObject<HTMLElement | null>, button: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    if (!open) return;
    const onEvent = (event: MouseEvent | FocusEvent | globalThis.KeyboardEvent) => {
      if (event instanceof globalThis.KeyboardEvent) {
        if (event.key !== "Escape") return;
        close();
        button.current?.focus();
      } else if (!root.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("mousedown", onEvent);
    document.addEventListener("focusin", onEvent);
    document.addEventListener("keydown", onEvent);
    return () => {
      document.removeEventListener("mousedown", onEvent);
      document.removeEventListener("focusin", onEvent);
      document.removeEventListener("keydown", onEvent);
    };
  }, [open, close, root, button]);
}

export function IconButton({ label, children, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" {...props} className={`icon-btn ${className}`} aria-label={label} title={label}>
      {children}
    </button>
  );
}

export function Card({ className = "", children, as: Tag = "section" }: { className?: string; children: ReactNode; as?: "section" | "div" | "article" | "aside" }) {
  return <Tag className={`card ${className}`}>{children}</Tag>;
}

export function Tag({ children, tone = "neutral", mono = false }: { children: ReactNode; tone?: "neutral" | "accent" | "success" | "warning" | "danger"; mono?: boolean }) {
  return <span className={`tag tag-${tone}${mono ? " mono" : ""}`}>{children}</span>;
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (value: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="toggle"
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle-knob" />
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  labelledBy,
  small = false,
}: {
  value: T;
  options: Array<{ value: T; label: ReactNode }>;
  onChange: (value: T) => void;
  label: string;
  /** Id of a visible label, when there is one. */
  labelledBy?: string;
  small?: boolean;
}) {
  // A radio group: one tab stop (the chosen option), the arrow keys move and choose.
  const group = useRef<HTMLDivElement>(null);
  const current = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    const to = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1 : step === undefined ? null : (current + step + options.length) % options.length;
    if (to === null) return;
    event.preventDefault();
    onChange(options[to]!.value);
    group.current?.querySelectorAll<HTMLButtonElement>("[role=radio]")[to]?.focus();
  };
  return (
    <div
      ref={group}
      className={`segmented${small ? " segmented-small" : ""}`}
      role="radiogroup"
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      onKeyDown={onKeyDown}
    >
      {options.map((option, i) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          tabIndex={i === current ? 0 : -1}
          className={option.value === value ? "active" : ""}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/**
 * A choice from a list (T/Scelta in the design): a native <select>, so the keyboard, screen
 * readers and phones handle it as they do every other. As wide as its container, or with
 * `fit` as wide as its longest option.
 */
export function Select<T extends string>({
  value,
  options,
  onChange,
  label,
  labelledBy,
  id,
  fit = false,
  className,
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string; lang?: string }>;
  onChange: (value: T) => void;
  /** The name screen readers read, when no visible label names it. */
  label?: string;
  /** Id of a visible label, when there is one. */
  labelledBy?: string;
  /** For a <label htmlFor>. */
  id?: string;
  fit?: boolean;
  className?: string;
}) {
  return (
    <span className={["select", fit && "select-fit", className].filter(Boolean).join(" ")}>
      <select
        id={id}
        className="input"
        value={value}
        aria-label={labelledBy ? undefined : label}
        aria-labelledby={labelledBy}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} lang={option.lang}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown size={16} aria-hidden />
    </span>
  );
}

/** A modal dialog (native <dialog>: focus stays inside, Esc closes it). */
export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={`dialog${wide ? " dialog-wide" : ""}`}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose(); // click on the backdrop
      }}
    >
      {open && (
        <div className="dialog-body">
          {/* Every dialog can be closed by touch too: phones have no Esc key. */}
          <div className="dialog-head">
            <h2 className="dialog-title">{title}</h2>
            <CloseButton onClick={onClose} />
          </div>
          {children}
          {footer && <div className="dialog-footer">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

function CloseButton({ onClick, className = "dialog-close" }: { onClick: () => void; className?: string }) {
  const t = useT();
  return (
    <button type="button" className={className} aria-label={t("app.common.close")} title={t("app.common.close")} onClick={onClick}>
      <X size={16} aria-hidden />
    </button>
  );
}

export function Loading({ label }: { label?: string }) {
  const t = useT();
  return (
    <div className="loading" role="status">
      <span className="loading-dot" />
      <span className="loading-dot" />
      <span className="loading-dot" />
      <span className="sr-only">{label ?? t("app.ui.loading")}</span>
    </div>
  );
}

export function ErrorNote({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const t = useT();
  return (
    <div className="error-note" role="alert">
      <p>{error.message}</p>
      {onRetry && (
        <Button kind="secondary" onClick={onRetry}>
          {t("app.ui.retry")}
        </Button>
      )}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}

/**
 * Puts elements into a translated text: withNodes(t("app.x"), { path: <code>{path}</code> })
 * fills its {path}. Placeholders without a node stay as they are.
 */
export function withNodes(text: string, nodes: Record<string, ReactNode>): ReactNode {
  return text.split(/\{(\w+)\}/).map((part, i) =>
    i % 2 === 0 ? part : <Fragment key={i}>{part in nodes ? nodes[part] : `{${part}}`}</Fragment>,
  );
}

// ---- toasts -------------------------------------------------------------------------

interface ToastAction {
  label: string;
  run: () => void;
}

interface Toast {
  id: number;
  message: string;
  tone: "neutral" | "success" | "danger";
  action?: ToastAction;
}

let toasts: Toast[] = [];
let nextId = 1;
const toastListeners = new Set<() => void>();
const emit = () => toastListeners.forEach((l) => l());

const dismiss = (id: number) => {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
};

/**
 * A short message at the bottom. An error stays until the owner closes it (it may need reading
 * twice); one with an action ("Undo") stays long enough to reach it; the others go by themselves.
 */
export function toast(message: string, tone: Toast["tone"] = "neutral", action?: ToastAction): void {
  const id = nextId++;
  toasts = [...toasts, { id, message, tone, action }];
  emit();
  if (tone !== "danger") setTimeout(() => dismiss(id), action ? 8000 : 3500);
}

export function Toasts() {
  const list = useSyncExternalStore(
    (listener) => {
      toastListeners.add(listener);
      return () => toastListeners.delete(listener);
    },
    () => toasts,
  );
  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map((item) => (
        <div key={item.id} className={`toast toast-${item.tone}`}>
          <span className="toast-message">{item.message}</span>
          {item.action && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                dismiss(item.id);
                item.action!.run();
              }}
            >
              {item.action.label}
            </button>
          )}
          {item.tone === "danger" && <CloseButton className="toast-close" onClick={() => dismiss(item.id)} />}
        </div>
      ))}
    </div>
  );
}
