/** Saves one setting at a time, from any card of Settings. */

import { invalidate, request, type Settings, setCached, useMutation } from "../../api/index.ts";
import { toast } from "../../toast.ts";
import { type Change, inTurn } from "./change.ts";

const save = inTurn((change: Change) => request("PUT /api/settings", { body: change }));

/** Sends a change and, once it is saved, shows the settings as the server has them now and says `said`. */
export function useSave(settings: Settings) {
  return useMutation((change: Change, _said: string) => save(change), {
    changes: "memory",
    done: (saved, _change, said) => {
      setCached("GET /api/settings", { ...settings, ...saved, source: "saved" });
      toast(said, "success");
    },
    failed: (error) => {
      toast(error.message, "danger");
      invalidate("GET /api/settings"); // it may have been saved, and only the answer lost
    },
  });
}
