/** The notes as resources: an app can attach one to a conversation ("@" in Claude). */

import { ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { MemoryError } from "../errors.ts";
import { encodePath } from "../github.ts";
import { titleOf } from "../search.ts";
import type { Toolbox } from "./toolbox.ts";

const noteUri = (path: string) => `memory://notes/${encodePath(path)}`;

export function registerNotes({ server, store, visible, pathOf }: Toolbox): void {
  server.registerResource(
    "note",
    new ResourceTemplate("memory://notes/{+path}", {
      list: async () => {
        const { files } = await store.snapshot();
        return {
          resources: Object.keys(files)
            .filter(visible)
            .sort((a, b) => a.localeCompare(b))
            .map((p) => ({ uri: noteUri(p), name: p, title: titleOf(files[p]!.content) || p, mimeType: "text/markdown" })),
        };
      },
      complete: {
        path: async (value) =>
          Object.keys((await store.snapshot()).files)
            .filter((p) => visible(p) && p.startsWith(value))
            .slice(0, 50),
      },
    }),
    { title: "Memory note", description: "A note of the shared memory, as Markdown.", mimeType: "text/markdown" },
    async (uri, { path }) => {
      const normalized = await pathOf(decodeURIComponent(String(path)));
      const file = visible(normalized) ? await store.read(normalized) : undefined;
      if (!file) throw new MemoryError(`"${normalized}" does not exist.`);
      return { contents: [{ uri: uri.href, mimeType: "text/markdown", text: file.content }] };
    },
  );
}
