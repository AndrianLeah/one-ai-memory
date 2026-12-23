/**
 * The web interface's JSON API: every route and what it answers. Types only, so the server
 * (src/web/) and the interface (web/src/api/) both import this file and a change on one side
 * that the other doesn't know is a type error.
 */

import type { Lang } from "./layouts.ts";

export interface Session {
  login: string;
  githubId: string;
  repo: string;
  branch: string;
  mcpUrl: string;
  /** Language the memory itself is written in (file names, starter notes). */
  memoryLang: Lang;
  mode: "wizard" | "manual";
}

/** GET /api/setup: where the setup wizard stands. Public: no session needed. */
export type SetupStep = "github" | "signin" | "repo" | "profile" | "connect" | "done";

/**
 * Something the owner has to fix before going on:
 * - step "github": app_gone (the app created earlier was deleted, or its key revoked);
 * - step "repo": wrong_install (installed on another account), no_repo (no repository
 *   given), repo_public (only public ones), all_repos (installed on "All repositories").
 * An app created under the wrong account is not in the status: the server redirects to
 * /?setup=wrong_account&app=…&account=…&type=… instead (pages/setup.tsx).
 */
export type SetupError =
  | "app_gone"
  | "wrong_install"
  | "no_repo"
  | "repo_public"
  | "all_repos"
  /** GitHub didn't answer about a repository that could be the copy of the project: no memory is chosen meanwhile. */
  | "copy_check_failed"
  /** More repositories than the server opens to tell the memory from the copy of the project. */
  | "too_many_repos"
  /** After the setup: the app no longer sees the memory repository as a private one (it is kept as it is). */
  | "memory_missing";

export type SetupStatus =
  | { mode: "manual"; step: "done" }
  | {
      mode: "wizard";
      step: SetupStep;
      signedIn: boolean;
      /**
       * GitHub login allowed to set up (OWNER_GITHUB_LOGIN): null when missing, and for
       * signed-out visitors once the setup is complete.
       */
      ownerLogin: string | null;
      ownerMissing: boolean;
      /** Language chosen at step 1 for the starter notes. */
      lang: Lang | null;
      mcpUrl: string;
      /** github.com/new, prefilled with a private repository. */
      newRepoUrl: string;
      /** Where the owner installs the GitHub App on the memory repository (signed in only). */
      installUrl: string | null;
      /**
       * The GitHub page where the owner changes the app's installation, which repositories
       * it sees (github.com/settings/installations/<id>): signed in only, null when unknown.
       */
      installationUrl: string | null;
      app: { name: string; htmlUrl: string } | null;
      repo: string | null;
      /** Several private repositories: the owner picks one (POST /api/setup/repo). */
      repoCandidates: string[];
      /** Public repositories the app was given: refused, the memory must be private. */
      publicRepos: string[];
      /** The owner's copy of the project, linked for one-click updates ("owner/name"). */
      codeRepo: string | null;
      error: SetupError | null;
    };

export interface MemoryEntry {
  path: string;
  title: string | null;
  /** The first line of its Status section, for a project. */
  status: string | null;
  bytes: number;
  entries: number;
  updated: string | null;
  updatedBy: string | null;
  protected: boolean;
}

export interface ProjectCard {
  path: string;
  version: string | null;
  title: string;
  status: string | null;
  summary: string | null;
  /** `twin`: another task of the note has the same text, so only the line says which one it is. */
  next: Array<{ line: number; text: string; twin?: true }>;
  open: number;
  updated: string | null;
}

export type HealthIssue =
  | { kind: "contextLarge"; path: string; percent: number }
  | { kind: "noteLarge"; path: string; kb: number }
  | { kind: "noSummary"; path: string }
  | { kind: "stale"; path: string; days: number }
  | { kind: "untitled"; path: string; count: number }
  | { kind: "brokenLink"; path: string; target: string }
  | { kind: "indexFull"; count: number; limit: number };

export interface Today {
  proposals: number;
  projects: ProjectCard[];
  contextBytes: number;
  contextPercent: number;
  issues: HealthIssue[];
}

export interface MemoryIndex {
  commit: string;
  proposals: number;
  /** proposte.md, or proposals.md for an English memory. */
  proposalsFile: string;
  files: MemoryEntry[];
}

export interface MemoryFile {
  path: string;
  content: string;
  version: string;
  protected: boolean;
}

export interface Change {
  sha: string;
  date: string;
  subject: string;
  label: string;
  client: string;
  sensitive: boolean;
}

export interface CommitDetail extends Change {
  parent: string | null;
  files: Array<{ path: string; status: string; previous: string | null; patch: string | null }>;
}

export interface SearchHit {
  path: string;
  title: string | null;
  score: number;
  snippet: string;
  /** Found by meaning only: none of the query's words is in it. */
  byMeaning?: boolean;
}

/** Search by meaning in Settings (GET /api/semantic, POST /api/semantic/fill). */
export interface SemanticStatus {
  state: "off" | "unavailable" | "paused" | "filling" | "ready";
  indexed: number;
  total: number;
  failedAt: string | null;
  /** The fill step just asked for failed. */
  error?: string | null;
}

/** add: a new line; change: a line replaced by another; remove: a line taken away. */
export type ProposalKind = "add" | "change" | "remove";

/** A section of a note that holds lines: a group of rules ("Global rules › Answers") or any list. */
export interface RuleGroup {
  path: string;
  rules: boolean;
  /** n: the rule's number across the groups; null outside the rules. */
  items: Array<{ n: number | null; text: string }>;
}

export interface PendingProposal {
  id: string;
  date: string;
  author: string;
  kind: ProposalKind;
  /** The new line (add, change), or the line to take away (remove). */
  rule: string;
  replaces: string | null;
  target: string;
  /** add: where the line goes (the proposal's section, else the last group of the rules). */
  group: string | null;
  when: string | null;
  why: string | null;
  body: string;
  /** The rules section's title, for a file that has none yet. */
  section: string;
  /** The line as it lands where the proposal says. */
  line: string;
  /** The line among the rules (with When / Why), and in any other list or table (the text alone). */
  lines: { rules: string; other: string };
  groups: RuleGroup[];
  /** change, remove: the line found in the file; null when it is gone. `under`: how many lines are nested under it, which a removal takes away too. */
  match: { path: string; n: number | null; text: string; under?: number } | null;
  /** add: an existing rule it looks like. */
  similar: { n: number; text: string; path: string } | null;
}

export interface DecidedProposal extends Change {
  decision: "approved" | "discarded";
  rule: string;
  reason: string | null;
}

export interface Proposals {
  proposalsFile: string;
  pending: PendingProposal[];
  decided: DecidedProposal[];
  globalGroups: RuleGroup[];
}

/** What a connection may do, as the owner sets it. */
export type AccessMode = "write" | "propose" | "read";

export interface Connection {
  id: string;
  /** An app connected with OAuth, or a token the owner created for a cloud agent. */
  kind: "oauth" | "token";
  label: string;
  clientName: string;
  /** What its consent granted: writing, or reading only. */
  canWrite: boolean;
  /** What it may do now (never more than its consent): write, propose or read. */
  mode: AccessMode;
  /** The folders it sees ("" for notes outside folders); null: every note. */
  folders: string[] | null;
  createdAt: string;
  lastUsed: string | null;
  activity: number[];
  /** Its chats in the same 14 days (tool calls with no gap over half an hour), and what they did. */
  chats: { chats: number; loaded: number; first: number; saved: number };
  /** When a chat last loaded the memory (memory_context). */
  lastLoaded: string | null;
}

export interface Connections {
  mcpUrl: string;
  connections: Connection[];
}

/** Past the size per note: list it under what needs care, or refuse the write. */
export type NoteSizeMode = "warn" | "refuse";

export interface Settings {
  protectedPaths: string[];
  blockSensitive: boolean;
  /** Search by meaning (Workers AI): on until the owner turns it off. */
  semanticSearch: boolean;
  /** The size per note in bytes: past it a note needs care ("warn") or assistants' writes are refused ("refuse"). */
  noteSizeLimit: number;
  noteSizeMode: NoteSizeMode;
  source: "saved" | "default";
  repo: string;
  branch: string;
  lastChange: Change | null;
  /** How the server reaches GitHub: the wizard's app (renews itself) or a personal token. */
  access: { kind: "token" } | { kind: "app"; name: string; htmlUrl: string };
  /** Expiry of the personal token (manual setup only). */
  tokenExpiresAt: string | null;
  sensitiveExceptions: Change[];
}

/** A release newer than the running version (GET /api/version). */
export interface Release {
  version: string;
  /** Release day, YYYY-MM-DD. */
  date: string;
  /** The release page on GitHub. */
  url: string;
  /** What changed, in the interface language (English when it has no translation). */
  notes: string[];
  /** A security fix: shown prominently. */
  security: boolean;
  /** Steps to do by hand: when set, neither this release nor a later one can be installed with one click. */
  manual: string | null;
}

/**
 * How this installation updates:
 * - "app": the GitHub App sees the owner's copy of the project, one click updates it;
 * - "enable": it doesn't yet, a one-time step on GitHub (enableUrl) adds the copy to the app;
 * - "terminal": manual setup (no GitHub App), updates run with `npm run update`.
 */
export type UpdateMode = "app" | "enable" | "terminal";

/** GET /api/version and POST /api/version/check: the running version and the newer ones. */
export interface VersionStatus {
  current: string;
  latest: string | null;
  behind: boolean;
  /** Only releases newer than the running one, newest first. */
  releases: Release[];
  /** One of those releases is a security fix. */
  security: boolean;
  checkedAt: string | null;
  /** The last look at the list of versions failed. */
  checkFailed: boolean;
  updates: {
    mode: UpdateMode;
    /** The owner's copy of the project ("owner/name"), when the app sees it. */
    repo: string | null;
    /** GitHub's page for the app's installation (mode "enable"). */
    enableUrl: string | null;
    /** The Worker's name, to find it in Cloudflare's dashboard (null when unknown). */
    worker: string | null;
  };
  /** An update was pushed to the copy and the running version is still older. */
  pending: { target: string; commit: string; since: string } | null;
}

/** POST /api/update: the commit pushed to the copy, or nothing to change. */
export type UpdateResult =
  | { ok: true; upToDate: true }
  | { ok: true; upToDate?: undefined; target: string; commit: string; changed: number; removed: number };

// ---- answers of the routes that change something ----------------------------------------------

/** A note after a write. `unchanged`: it already had this content, and nothing was committed. */
export interface Saved {
  path: string;
  version: string;
  commit?: string;
  unchanged?: true;
}

/** POST /api/line: the note's text as the change left it, for the page to show at once. */
export interface LineSaved extends Saved {
  content: string;
}

/** POST /api/import: `skipped` counts the lines left out for their length or number. */
export interface Imported {
  added: number;
  duplicates: number;
  sensitive: number;
  skipped: number;
}

/** GET /api/connections/preview: the text a connection receives from memory_context. */
export interface ConnectionPreview {
  text: string;
  bytes: number;
}

/** PUT /api/settings: any of them, the others stay as they are. The two lists change protectedPaths one entry at a time. */
export type SettingsChange = Partial<Pick<Settings, "protectedPaths" | "blockSensitive" | "semanticSearch" | "noteSizeLimit" | "noteSizeMode">> & {
  addProtected?: string[];
  removeProtected?: string[];
};
export type SavedSettings = Required<Pick<Settings, "protectedPaths" | "blockSensitive" | "semanticSearch" | "noteSizeLimit" | "noteSizeMode">>;

/** The body of an error, whatever the route. */
export interface ApiFailure {
  error: string;
  /** Which error, for the interface to tell apart (a message key of src/i18n.ts). */
  code?: string;
  /** Something changed since the page read it: reload before trying again. */
  conflict?: true;
  /** What looks like sensitive data; the same request with allowSensitive goes through. */
  sensitive?: SensitiveKind;
  signedOut?: true;
  setup?: boolean;
}

/** What the check for sensitive data finds, as an assistant reads it; the interface has its own words for each. */
export type SensitiveKind =
  | "a private key"
  | "a GitHub token"
  | "a One AI Memory token"
  | "an OpenAI/Anthropic-style API key"
  | "an AWS access key"
  | "a Google API key"
  | "a Slack token"
  | "a Stripe live key"
  | "a JSON Web Token"
  | "a password"
  | "a payment card number"
  | "an IBAN"
  | "an Italian tax code (codice fiscale)";

/** The setup wizard's routes: public until the owner signs in. */
export interface SetupApi {
  "GET /api/setup": SetupStatus;
  /** The form GitHub creates the app from. */
  "POST /api/setup/github": { action: string; manifest: string };
  "POST /api/setup/recheck": SetupStatus;
  "POST /api/setup/repo": SetupStatus;
  "POST /api/setup/profile": { ok: true };
  "POST /api/setup/finish": { ok: true };
}

/** Every route of the signed-in API and its answer. */
export interface Api {
  "GET /api/session": Session;
  "POST /api/logout": { ok: true };
  "GET /api/version": VersionStatus;
  "POST /api/version/check": VersionStatus;
  "POST /api/update": UpdateResult;
  "GET /api/connections": Connections;
  "POST /api/connections/tokens": { id: string; label: string; token: string };
  "POST /api/connections/regenerate": { id: string; token: string };
  "POST /api/connections/revoke": { revoked: string };
  "POST /api/connections/rename": { id: string; label: string };
  "POST /api/connections/access": { id: string; mode: AccessMode; folders: string[] | null };
  "GET /api/connections/preview": ConnectionPreview;
  "GET /api/settings": Settings;
  "PUT /api/settings": SavedSettings;
  "GET /api/semantic": SemanticStatus;
  "POST /api/semantic/fill": SemanticStatus;
  "GET /api/memory": MemoryIndex;
  "GET /api/file": MemoryFile;
  "PUT /api/file": Saved;
  "DELETE /api/file": { path: string; commit: string };
  "POST /api/line": LineSaved;
  "POST /api/move": Saved;
  "POST /api/restore": Saved;
  "GET /api/links": { backlinks: Array<{ path: string; title: string }> };
  "GET /api/today": Today;
  "GET /api/search": { mode: "hybrid" | "keyword"; hits: SearchHit[] };
  "GET /api/history": { commits: Change[] };
  "GET /api/activity": { commits: Change[]; more: boolean };
  "GET /api/commit": CommitDetail;
  "POST /api/revert": { paths: string[] };
  "GET /api/proposals": Proposals;
  "POST /api/proposals/approve": { target: string; line: string; kind: ProposalKind };
  "POST /api/proposals/discard": { discarded: string };
  "POST /api/import": Imported;
}
export type Route = keyof Api;
