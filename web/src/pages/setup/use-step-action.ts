/** The requests of a step's buttons: one at a time, with the error kept for the step to show. */

import { useState } from "react";
import { ApiError, useMutation } from "../../api/index.ts";

/**
 * `run` names the button, so `busy` says which one is working. An action awaits the new status (reload),
 * or whatever takes the page away, so the buttons stay busy until then. A 401 means the session is gone:
 * loading the page again brings back the "sign in" step.
 */
export function useStepAction() {
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const { run, busy } = useMutation(
    async (button: string, action: () => Promise<unknown>) => {
      setName(button);
      setError(null);
      await action();
      return true;
    },
    {
      failed: (caught) => {
        if (caught instanceof ApiError && caught.signedOut) location.assign("/");
        else setError(caught);
      },
    },
  );
  return { run, busy: busy ? name : null, error };
}

/** For an action that leaves the page: should the next one never open, the buttons come back. */
export const leaving = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 15_000));
