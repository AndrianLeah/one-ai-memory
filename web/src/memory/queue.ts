/**
 * Our own changes to a note, sent one at a time: each goes on what the one before left, so none is refused
 * because of another. No React.
 */

export interface NoteChange<R> {
  /**
   * "tick": a step is ticked, and every line stays where it is. "rule": a rule is added, changed or deleted; it
   * is known by its line, which ticks don't move. "text": the whole note, only ever on the version it was written on.
   */
  kind: "tick" | "rule" | "text";
  path: string;
  /** The version it was asked on: the one the page shows, or for an `undo` one of some time ago. Empty when there is no note. */
  version: string;
  undo?: boolean;
  send: (version: string) => Promise<R>;
}

/** What a change that landed leaves: the note's new version, and for a tick the one it was made `on`, when that may not be the one it was given. */
interface Landed {
  version: string;
  on?: string;
}

/** A tick that was not sent, since the one before it was refused: the note is not what they were asked on. */
export class NotSent extends Error {}

export interface NoteQueue {
  /** Sends a change when its turn comes. */
  ask: <R extends Landed>(change: NoteChange<R>) => Promise<R>;
  /** Null when the note read at this version has all our changes; else it resolves once none is on its way, and the note is to be read again. */
  behind: (path: string, version: string) => Promise<void> | null;
}

/** A note our changes go to. */
interface Going {
  /** The versions with the lines of the newest: what was asked on one of them holds on it. */
  versions: Set<string>;
  newest: string;
  /** Resolves when the last change asked for is over: false when it was a tick that didn't land. */
  turn: Promise<boolean>;
  waiting: number;
}

export function createNoteQueue(): NoteQueue {
  const notes = new Map<string, Going>();

  return {
    async ask({ kind, path, version, undo = false, send }) {
      let note = notes.get(path);
      // With nothing on its way, the page has read the note as it is now.
      if (!note || (!undo && note.waiting === 0 && note.newest !== version)) {
        notes.set(path, (note = { versions: new Set([version]), newest: version, turn: Promise.resolve(true), waiting: 0 }));
      }
      const going = note;
      const before = going.turn;
      const answer = (async () => {
        if (!(await before) && kind === "tick") throw new NotSent();
        const landed = await send(kind !== "text" && going.versions.has(version) ? going.newest : version);
        // A tick made on a note that is not one of these: their lines may be others there.
        if (kind !== "tick" || (landed.on !== undefined && !going.versions.has(landed.on))) going.versions.clear();
        if (landed.on !== undefined) going.versions.add(landed.on);
        going.versions.add(landed.version);
        going.newest = landed.version;
        return landed;
      })();
      going.waiting++;
      going.turn = answer.then(
        () => true,
        () => kind !== "tick",
      );
      try {
        return await answer;
      } finally {
        if (--going.waiting === 0) going.turn = Promise.resolve(true);
      }
    },
    behind(path, version) {
      const note = notes.get(path);
      if (!note || (note.waiting === 0 && note.newest === version)) return null;
      return (async () => {
        while (note.waiting > 0) await note.turn;
      })();
    },
  };
}

/** The queue of the whole interface: a step ticked on Today and the same note's page go through it alike. */
export const noteQueue = createNoteQueue();
