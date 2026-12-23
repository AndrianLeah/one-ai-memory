/** Changes asked of the server, one at a time: the logic behind useMutation (index.ts), without React. */

export interface RunEvents<R> {
  busy: (on: boolean) => void;
  done: (result: R) => void;
  failed: (error: Error) => void;
}

/**
 * Runs an action, and says whether it was done: false when it failed, when it gave null (the owner took it
 * back: useSensitiveGuard), or when another one was still on its way and this one was dropped.
 */
export type Run = <R>(action: () => Promise<R | null>, events: RunEvents<R>) => Promise<boolean>;

export function createRunner(): Run {
  // Not the page's "busy": two presses in a row both come before the page is drawn again.
  let running = false;
  return async (action, events) => {
    if (running) return false;
    running = true;
    events.busy(true);
    let result;
    try {
      result = await action();
    } catch (error) {
      events.failed(error as Error);
      return false;
    } finally {
      running = false;
      events.busy(false);
    }
    if (result === null) return false;
    events.done(result);
    return true;
  };
}
