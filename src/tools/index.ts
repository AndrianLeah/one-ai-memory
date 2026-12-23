/** The MCP tools, prompts and resources: what every connected assistant can do with the shared memory. */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { GitHubStore } from "../store.ts";
import { registerPrompts } from "./prompts.ts";
import { registerReadTools } from "./read.ts";
import { registerNotes } from "./resources.ts";
import type { Session } from "./session.ts";
import { toolboxOf } from "./toolbox.ts";
import { registerWriteTools } from "./write.ts";

export { CONTEXT_LIMIT, INDEX_LIMIT, memoryContextText } from "./context.ts";
export { memoryProtocol, SERVER_INSTRUCTIONS } from "./protocol.ts";
export type { Session } from "./session.ts";

/** Registers what this connection may use: reading for all, writing and the prompts for those that can change notes. */
export function registerMemoryTools(server: McpServer, store: GitHubStore, session: Session): void {
  const toolbox = toolboxOf(server, store, session);
  registerReadTools(toolbox);
  registerNotes(toolbox);
  if (session.mode === "read") return;
  registerWriteTools(toolbox);
  // The prompts edit and archive notes: a connection that only proposes has no tool for them.
  if (session.mode === "write") registerPrompts(server, session.layout);
}
