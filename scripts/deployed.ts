// What a terminal install remembers of its deploys, in the clone's own git settings: the commit last put online
// from here. An update moves the folder first and deploys last: without this, a run that failed in between would
// look finished to the next one.

import { type Shell, translator } from "./shell.ts";

const DEPLOYED = "oam.deployed";

/** The commit this folder is at; empty when it isn't a git clone. */
export const headCommit = (shell: Shell): string => shell.run("git", ["rev-parse", "HEAD"]).out;

/**
 * The commit last put online from here, or null when it isn't known: never recorded, forgotten, or gone from git.
 * A deploy by hand leaves no trace, and neither does an update made by a version older than this file.
 */
export function deployedCommit(shell: Shell): string | null {
  const commit = shell.run("git", ["config", "--local", "--get", DEPLOYED]).out;
  return commit && shell.run("git", ["cat-file", "-e", `${commit}^{commit}`]).ok ? commit : null;
}

export function recordDeployed(shell: Shell, commit: string): void {
  if (!commit) return;
  const { ok, err } = shell.run("git", ["config", "--local", DEPLOYED, commit]);
  if (ok) return;
  const t = translator(shell);
  shell.log(
    t(
      `\nNon sono riuscito a segnare che questa versione è online, quindi il prossimo npm run update non lo saprà:\n${err}`,
      `\nCouldn't note down that this version is online, so the next npm run update won't know it:\n${err}`,
    ),
  );
}

/** Another version may be online by now: until the next deploy from here, it isn't known which. */
export const forgetDeployed = (shell: Shell): void => void shell.run("git", ["config", "--local", "--unset", DEPLOYED]);
