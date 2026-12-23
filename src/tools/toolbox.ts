/** What the tools share: how they answer, and the notes they may name. */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { MemoryError } from "../errors.ts";
import { normalizePath } from "../guard.ts";
import type { GitHubStore } from "../store.ts";
import { fold, weightOf } from "../text.ts";
import { type Session, visibleTo } from "./session.ts";

/** What a group of tools is registered with. */
export interface Toolbox {
  server: McpServer;
  store: GitHubStore;
  session: Session;
  /** Notes outside the connection's folders do not exist for it. */
  visible: (path: string) => boolean;
  /**
   * A path as an assistant wrote it. A note that is there keeps its own name, even one the rules for
   * new names refuse (made on GitHub, or by another program).
   */
  pathOf: (input: string) => Promise<string>;
  /** Refuses a path nothing is at, naming the notes it may have meant. */
  notFound: (path: string) => Promise<never>;
}

export function toolboxOf(server: McpServer, store: GitHubStore, session: Session): Toolbox {
  const visible = visibleTo(session);
  return {
    server,
    store,
    session,
    visible,
    pathOf: async (input) => {
      const { files } = await store.snapshot();
      return Object.hasOwn(files, input.trim()) ? input.trim() : normalizePath(input);
    },
    notFound: async (path) => {
      const { files } = await store.snapshot();
      const words = fold(path.replace(/\.md$/i, "")).split(/[^\p{L}\p{N}]+/u).filter((word) => weightOf(word) >= 3);
      const similar = Object.keys(files)
        .filter((other) => visible(other) && words.some((word) => fold(other).includes(word)))
        .slice(0, 5);
      throw new MemoryError(
        `"${path}" does not exist.` + (similar.length ? ` Similar files: ${similar.join(", ")}.` : " Use memory_search or memory_context to find files."),
      );
    },
  };
}

const textResult = (text: string): CallToolResult => ({ content: [{ type: "text", text }] });

/** A tool's answer: its text, or the error the assistant can act on. */
export async function run(work: () => Promise<string>): Promise<CallToolResult> {
  try {
    return textResult(await work());
  } catch (error) {
    if (error instanceof MemoryError) return { ...textResult(error.message), isError: true };
    console.error("Tool failed", error);
    return {
      ...textResult("Unexpected server error. The change may or may not have been saved: check memory_history before retrying."),
      isError: true,
    };
  }
}

/** A commit's id as people read it. */
export const short = (sha: string): string => sha.slice(0, 7);
