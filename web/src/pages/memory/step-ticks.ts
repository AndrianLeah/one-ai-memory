/** The next steps ticked from Today and from a note's page, and what their boxes show (web/src/memory/ticks.ts). */

import { useSyncExternalStore } from "react";
import { changeCached, memoryChanged, request } from "../../api/index.ts";
import { noteQueue } from "../../memory/queue.ts";
import { createTicks, fileAfter, type Ticks, todayAfter } from "../../memory/ticks.ts";
import { toast } from "../../toast.ts";
import { noteNow } from "./note-now.ts";

const listeners = new Set<() => void>();
let changes = 0;

/** Closing the tab now would lose the ticks that wait for their turn: the browser asks first. */
const warn = (event: BeforeUnloadEvent) => event.preventDefault();

const ticks: Ticks = createTicks(
  {
    send: ({ path, version, line, done }) => request("POST /api/line", { body: { path, version, op: "tick", line, done } }),
    read: noteNow,
    saved(tick, version) {
      changeCached("GET /api/file", { path: tick.path }, (file) => fileAfter(file, tick, version));
      changeCached("GET /api/today", undefined, (today) => todayAfter(today, tick, version));
      memoryChanged();
    },
    failed(error) {
      toast(error.message, "danger");
      memoryChanged();
    },
    changed() {
      if (ticks.busy()) window.addEventListener("beforeunload", warn);
      else window.removeEventListener("beforeunload", warn);
      changes++;
      for (const listener of listeners) listener();
    },
  },
  noteQueue,
);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useStepTicks(): Ticks {
  useSyncExternalStore(subscribe, () => changes, () => changes);
  return ticks;
}
