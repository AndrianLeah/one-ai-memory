/** Moving a project to the archive, out of the index assistants load, and back: from the note's page and from Today. */

import type { Lang } from "../../../../src/layouts.ts";
import { archivedPath, isArchived, restoredPath } from "../../../../src/vocabulary.ts";
import { memoryChanged, request, useMutation } from "../../api/index.ts";
import { useT } from "../../i18n/index.ts";
import { toast } from "../../toast.ts";

/** `moved` hears where the note is now, also after an undo. */
export function useArchive(lang: Lang, moved: (path: string) => void = () => undefined) {
  const t = useT();
  const said = (path: string) => t(isArchived(path) ? "app.note.archived" : "app.note.restored");
  const move = (from: string, to: string, version: string) => request("POST /api/move", { body: { from, to, version } });

  return useMutation(({ path, version }: { path: string; version: string }) => move(path, isArchived(path) ? restoredPath(path, lang) : archivedPath(path, lang), version), {
    changes: "memory",
    done(there, { path }) {
      // A slip of the finger costs nothing.
      const undo = async () => {
        try {
          await move(there.path, path, there.version);
        } catch (error) {
          return toast((error as Error).message, "danger");
        }
        memoryChanged();
        toast(said(path), "success");
        moved(path);
      };
      toast(said(there.path), "success", { label: t("app.common.undo"), run: () => void undo() });
      moved(there.path);
    },
  });
}
