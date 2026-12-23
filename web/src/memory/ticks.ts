/**
 * Ticking a project's next steps, from Today and from the note's page: what the boxes show while their
 * requests wait for their turn. No React: useStepTicks (web/src/pages/memory/step-ticks.ts) uses it.
 */

import type { MemoryFile, Today } from "../../../src/api-types.ts";
import { taskNames, tickTask } from "../../../src/sections.ts";
import { ApiError } from "../api/client.ts";
import { createNoteQueue, type NoteQueue, NotSent } from "./queue.ts";

/** A step of a note: its line (0-based), and what it is known by when the lines have moved (taskNames): its plain text, or nothing when another step has the same. */
export interface Step {
  path: string;
  line: number;
  text: string;
}

/** A step to tick or untick, in the note at that version. */
export interface Tick extends Step {
  version: string;
  done: boolean;
}

interface TickEvents {
  send: (tick: Tick) => Promise<{ version: string }>;
  /** Reads the note now; null when it is gone. */
  read: (path: string) => Promise<MemoryFile | null>;
  /** The note has it now, at this version. */
  saved: (tick: Tick, version: string) => void;
  failed: (error: Error) => void;
  /** What asked() answers is different: the boxes are to be drawn again. */
  changed: () => void;
}

/** The way to take a tick back; resolves to whether it was. */
export type Undo = () => Promise<boolean>;

export interface Ticks {
  /** Null when it could not be saved: the box goes back, and so do the ones pressed after it. */
  tick: (step: Tick) => Promise<Undo | null>;
  /** What the owner asked of a box, while its request is on its way. */
  asked: (step: Step) => boolean | undefined;
  /** Some are on their way, or wait for their turn. */
  busy: () => boolean;
}

/** `queue`: the one all the changes to the notes go through. */
export function createTicks({ send, read, saved, failed, changed }: TickEvents, queue: NoteQueue = createNoteQueue()): Ticks {
  const boxes = new Map<string, { done: boolean }>();
  const boxOf = ({ path, line, text }: Step) => JSON.stringify([path, text || line]);

  /**
   * Saves a tick, and gives it as it was made. In a note that changed meanwhile it goes where the same step is by
   * now; it is refused when that step can't be told: it is not there, or another has the same words, then or now.
   */
  const land = async (tick: Tick): Promise<{ tick: Tick; version: string }> => {
    try {
      return { tick, version: (await send(tick)).version };
    } catch (error) {
      if (!(error instanceof ApiError) || !error.conflict) throw error;
      const now = tick.text ? await read(tick.path) : null;
      const there = now && [...taskNames(now.content)].find(([, text]) => text === tick.text);
      if (!there) throw error;
      const moved = { ...tick, version: now.version, line: there[0] };
      return { tick: moved, version: (await send(moved)).version };
    }
  };

  /** Sends a step when its turn comes, and gives it as it is in the note's new version. */
  const ask = async (step: Tick, undo = false): Promise<Tick | null> => {
    const answer = queue.ask({
      kind: "tick",
      path: step.path,
      version: step.version,
      undo,
      async send(version) {
        const { tick, version: now } = await land({ ...step, version });
        saved(tick, now);
        return { version: now, on: tick.version, tick: { ...tick, version: now } };
      },
    });
    const box = boxOf(step);
    const asked = { done: step.done };
    boxes.set(box, asked);
    changed();
    try {
      return (await answer).tick;
    } catch (error) {
      if (!(error instanceof NotSent)) failed(error as Error);
      return null;
    } finally {
      if (boxes.get(box) === asked) boxes.delete(box);
      changed();
    }
  };

  return {
    async tick(step) {
      const made = await ask(step);
      return made && (async () => (await ask({ ...made, done: !step.done }, true)) !== null);
    },
    asked: (step) => boxes.get(boxOf(step))?.done,
    busy: () => boxes.size > 0,
  };
}

/** The note the tick was made on, with the step ticked: what the page shows until it is read again. */
export const fileAfter = (file: MemoryFile, { version, line, done }: Tick, now: string): MemoryFile =>
  file.version === version ? { ...file, content: tickTask(file.content, line, done)?.content ?? file.content, version: now } : file;

/** The same for Today, where a step that is done goes away. */
export const todayAfter = (today: Today, { path, version, line, done }: Tick, now: string): Today => ({
  ...today,
  projects: today.projects.map((project) => {
    if (project.path !== path || project.version !== version) return project;
    const next = done ? project.next.filter((step) => step.line !== line) : project.next;
    return { ...project, version: now, next, open: project.open - (project.next.length - next.length) };
  }),
});
