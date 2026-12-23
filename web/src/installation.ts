/** The GitHub App's installation, for the setup wizard and for the updates: what GitHub sends back, and a new look at it. */

import { request, type SetupStatus } from "./api/index.ts";
import { installationIdIn } from "./outside.ts";
import { dropParams } from "./router.ts";

/**
 * After installing the app or changing its repositories, GitHub comes back to
 * /?installation_id=<n>&setup_action=install|update. Gives that installation once: the address loses it.
 */
export function takeInstallationId(): number | null {
  const id = installationIdIn(location.search);
  if (id !== null) dropParams(["installation_id", "setup_action"]);
  return id;
}

/** The server looks at the installation (and the repositories it sees) again. */
export const recheckInstallation = (installationId: number | null): Promise<SetupStatus> =>
  request("POST /api/setup/recheck", { body: installationId === null ? undefined : { installationId } });
