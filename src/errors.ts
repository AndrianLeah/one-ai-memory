/** The server's own errors. Each says who its text is for: the owner (translated), or the assistant (English). */

import type { MessageKey } from "./i18n.ts";

/** An error whose message, in the person's language, is meant for them (`key` in src/i18n.ts). */
export class HttpError extends Error {
  override name = "HttpError";
  readonly status: number;
  readonly key: MessageKey;
  /** Placeholders of the message, and fields the interface reads from the answer. */
  readonly extra: Record<string, unknown>;
  constructor(status: number, key: MessageKey, extra: Record<string, unknown> = {}) {
    super(key);
    this.status = status;
    this.key = key;
    this.extra = extra;
  }
}

/** An error whose message is safe and useful to show to the assistant. `owner`: the same problem for the web interface. */
export class MemoryError extends Error {
  override name = "MemoryError";
  readonly owner: HttpError | undefined;
  constructor(message: string, owner?: HttpError) {
    super(message);
    this.owner = owner;
  }
}

/** The file changed (or appeared) since the caller read it. */
export class ConflictError extends MemoryError {
  override name = "ConflictError";
  constructor(message = "changed") {
    super(message, new HttpError(409, "conflict", { conflict: true }));
  }
}

/** GitHub refused the app's access: the app was deleted, suspended or uninstalled, or its key revoked. */
export class GithubAccessError extends Error {
  override name = "GithubAccessError";
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** Signing in with GitHub did not work; `reason` is GitHub's own word for it. */
export class SignInError extends Error {
  override name = "SignInError";
  readonly reason: string;
  constructor(reason: string) {
    super(`Sign-in with GitHub failed: ${reason}`);
    this.reason = reason;
  }
}

/** KV could not be read or written (src/kv.ts). */
export class StorageError extends Error {
  override name = "StorageError";
}

/** What the owner is told about an error, whatever threw it; null when it is unexpected. */
export function forOwner(error: unknown): HttpError | null {
  if (error instanceof HttpError) return error;
  if (error instanceof MemoryError) return error.owner ?? null;
  if (error instanceof GithubAccessError) return new HttpError(503, "githubRefused");
  if (error instanceof StorageError) return new HttpError(503, "storageFailed");
  if (error instanceof SignInError) return new HttpError(502, "signInNotConfirmed", { reason: error.reason });
  return null;
}
