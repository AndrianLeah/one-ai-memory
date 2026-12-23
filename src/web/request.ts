/** One signed-in request to the web interface's API: who asks, and the memory it works on. */

import type { Api, Route } from "../api-types.ts";
import { commitMessage, sensitiveTrailer } from "../commits.ts";
import type { Runtime } from "../config.ts";
import type { WebEnv } from "../env.ts";
import { ConflictError, HttpError } from "../errors.ts";
import { type GithubFetch, globalFetch, ownerAuthor } from "../github.ts";
import { findSecret, MAX_RULE_LENGTH, normalizePath } from "../guard.ts";
import { readJson, text } from "../http.ts";
import type { Lang } from "../layouts.ts";
import { openMemory, type OpenMemory, type ServerOptions } from "../open-memory.ts";
import type { OpenSession, WebSession } from "../session.ts";
import type { CommitOptions, GitHubStore, MemoryFile } from "../store.ts";
import { singleLine } from "../text.ts";

/** The app an owner's commit names after "via:", next to their login. */
const WEB_CLIENT = "web";

/** A handler for each route of src/api-types.ts, answering what it declares: a missing one, or another answer, is a type error. */
export type Handlers = { [R in Route]: (web: WebRequest) => Promise<Api[R]> | Api[R] };

export class WebRequest {
  readonly request: Request;
  readonly env: WebEnv;
  readonly rt: Runtime;
  /** The interface's language; the memory has its own (memory.layout). */
  readonly lang: Lang;
  readonly options: ServerOptions;
  readonly url: URL;
  readonly query: URLSearchParams;
  readonly session: WebSession;
  readonly sessionId: string;
  readonly memory: OpenMemory;
  readonly fetch: GithubFetch;
  /** The answer's own headers, when a handler sets some (a cookie). */
  readonly headers = new Headers();

  constructor(request: Request, env: WebEnv, rt: Runtime, lang: Lang, { id, session }: OpenSession, options: ServerOptions) {
    this.request = request;
    this.env = env;
    this.rt = rt;
    this.lang = lang;
    this.options = options;
    this.url = new URL(request.url);
    this.query = this.url.searchParams;
    this.sessionId = id;
    this.session = session;
    this.memory = openMemory(env, rt, options);
    this.fetch = options.fetch ?? globalFetch;
  }

  /** The request's JSON body. */
  body(): Promise<Record<string, unknown>> {
    return readJson(this.request);
  }

  /** The commit of something the owner does: written as themself, "via: <login> · web". */
  commit(reason: string, ...trailers: Array<string | null | undefined>): CommitOptions {
    const { login } = this.session;
    return { message: commitMessage(reason, { label: login, client: WEB_CLIENT }, ...trailers), author: ownerAuthor(this.session) };
  }

  /** The owner gets the same check for sensitive data as assistants, with the same way out: the trailer to commit, or null. */
  async sensitive(texts: string[], allow: unknown = false): Promise<string | null> {
    const kind = texts.map(findSecret).find(Boolean);
    if (!kind) return null;
    if (allow === true) return sensitiveTrailer.byOwner(kind);
    if (!(await this.memory.settings()).blockSensitive) return sensitiveTrailer.disabled(kind);
    throw new HttpError(422, "sensitive", { sensitive: kind });
  }
}

// ---- what a request names ------------------------------------------------------

/** A note's path: as it is in the memory, or a new one that follows the rules for names. */
export async function pathIn(store: GitHubStore, input: unknown): Promise<string> {
  const path = text(input);
  if (Object.hasOwn((await store.snapshot()).files, path)) return path;
  try {
    return normalizePath(path);
  } catch {
    throw new HttpError(400, "badPath");
  }
}

/** The note as the page read it: gone, or changed since, is a refusal. */
export async function noteAt(store: GitHubStore, path: string, version: unknown): Promise<MemoryFile> {
  const note = await store.read(path);
  if (!note) throw new HttpError(404, "noteMissing");
  if (note.version !== version) throw new ConflictError();
  return note;
}

/** A commit's id, whole or shortened. */
export function commitId(input: unknown): string {
  const sha = text(input);
  if (!/^[0-9a-f]{7,64}$/.test(sha)) throw new HttpError(400, "badRequest");
  return sha;
}

/** A rule as one line: refused past MAX_RULE_LENGTH, never cut, so its When and Why can't be lost. */
export function ruleLine(rule: string): string {
  const line = singleLine(rule);
  if (line.length > MAX_RULE_LENGTH) throw new HttpError(400, "ruleTooLong", { length: String(line.length), max: String(MAX_RULE_LENGTH) });
  return line;
}
