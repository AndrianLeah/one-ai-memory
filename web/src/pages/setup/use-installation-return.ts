import { useEffect, useState } from "react";
import { ApiError, type Resource, type SetupStatus, useMutation } from "../../api/index.ts";
import { recheckInstallation, takeInstallationId } from "../../installation.ts";

export interface InstallationReturn {
  /** The installation GitHub sent back is being checked. */
  checking: boolean;
  error: Error | null;
}

/**
 * After installing (or changing) the app, GitHub comes back with the installation in the address: once
 * signed in, the server checks it, then the page takes the new status. An error belongs to the status
 * it was for, so a new status clears it.
 */
export function useInstallationReturn(status: SetupStatus, reload: Resource<SetupStatus>["reload"]): InstallationReturn {
  const [failure, setFailure] = useState<{ status: SetupStatus; error: Error } | null>(null);
  const signedIn = status.mode === "wizard" && status.signedIn;
  const { run, busy } = useMutation(
    async (installationId: number) => {
      await recheckInstallation(installationId);
      await reload();
      return true;
    },
    {
      failed: (error) => {
        if (error instanceof ApiError && error.signedOut) location.assign("/");
        else setFailure({ status, error });
      },
    },
  );

  useEffect(() => {
    const id = signedIn ? takeInstallationId() : null;
    if (id !== null) void run(id);
  }, [signedIn]);

  return { checking: busy, error: failure?.status === status ? failure.error : null };
}
