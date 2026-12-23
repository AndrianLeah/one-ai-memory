/** Who calls the tools: the connection, what the owner lets it do now, and how this memory is laid out. */

import { type AccessMode, canSee } from "../access.ts";
import { CONTEXT_FILE } from "../layouts.ts";
import type { Semantic } from "../semantic/engine.ts";
import type { Settings } from "../settings.ts";
import type { MemoryLayout } from "../vocabulary.ts";

export interface Session {
  githubId: string;
  login: string;
  /** The connection's name and its app, as commits and memory_context say them. */
  label: string;
  clientName: string;
  /** What it may do (src/access.ts): "propose" sends every change through the proposals. */
  mode: AccessMode;
  /** The folders it sees ("" for notes outside folders); null: every note. */
  folders: readonly string[] | null;
  /** The owner's settings: protected paths, sensitive data, size per note. */
  settings: Settings;
  /** The memory's language and where it keeps its special files. */
  layout: MemoryLayout;
  /** Search by meaning, when the Worker has Workers AI and the owner left it on. */
  semantic: Semantic | null;
}

/** Which notes a connection sees: all of them, or its folders plus context.md and the proposals file. */
export function visibleTo({ folders, layout }: Pick<Session, "folders" | "layout">): (path: string) => boolean {
  const always = [CONTEXT_FILE, layout.proposals];
  return (path) => canSee(path, folders, always);
}

/** "projects/work/, journal/ and the notes outside folders", for the rules and the index. */
export function describeFolders(folders: readonly string[]): string {
  const named = folders.filter(Boolean);
  const parts = [...named, ...(folders.includes("") ? ["the notes outside folders"] : [])];
  return parts.length ? parts.join(", ") : "no other note";
}
