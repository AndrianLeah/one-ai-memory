// Updates One AI Memory installed from a terminal (npm run setup, or the manual
// install) to the newest release: moves this folder to the newest v<x.y.z> tag,
// installs the exact dependencies and deploys again. Run: npm run update
//
//   npm run update -- <your-github-username>   also deploys with OWNER_GITHUB_LOGIN set, like npm run setup
//   npm run update -- --main                   the newest commit of main instead of the newest release
//
// Without a username, OWNER_GITHUB_LOGIN is empty after the deploy, which is fine
// once the setup is done: the server then knows its owner from the setup (or from
// ALLOWED_GITHUB_USER_ID). The deploy also sets INSTALL_SOURCE to "terminal", so
// Settings shows this command (there is no copy on GitHub to update with one click).
//
// A release that needs steps by hand (a "Manual:" line in CHANGELOG.md) shows them
// and asks before anything is installed. If npm ci or the deploy fails, run the same
// command again: it goes on from there. It knows what is online only from its own
// deploys (scripts/deployed.ts): when it can't be sure, it says so and doesn't guess.
//
// Installed with the "Deploy to Cloudflare" button? Update from the web
// interface instead: Settings, Version.

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { compareVersions, isReleaseVersion } from "../src/release-format.ts";
import { manualSteps } from "./changelog.ts";
import { deployedCommit, forgetDeployed, headCommit, recordDeployed } from "./deployed.ts";
import { sortLocalChanges } from "./local-changes.ts";
import { changedFiles, confirm, isAncestor, localShell, parseLogin, runOrThrow, type Shell, Stop, translator } from "./shell.ts";

const UPSTREAM = /github\.com[:/]AndrianLeah\/one-ai-memory(\.git)?\/?$/i;

export async function main(args: string[], shell: Shell = localShell()): Promise<void> {
  const t = translator(shell);
  const say = (it: string, en: string) => shell.log(t(it, en));

  const toMain = args.includes("--main");
  if (args.some((arg) => arg.startsWith("-") && arg !== "--main")) {
    throw new Stop(t("Uso: npm run update -- [nome-utente-github] [--main]", "Usage: npm run update -- [github-username] [--main]"));
  }
  const typed = args.find((arg) => !arg.startsWith("-"));
  const login = typed ? parseLogin(typed) : null;
  if (typed && !login) throw new Stop(t("Nome utente GitHub non valido.", "Invalid GitHub username."));
  const asked = [login, toMain && "--main"].filter(Boolean).join(" ");
  const again = `npm run update${asked && ` -- ${asked}`}`;

  checkClone(shell);
  checkRebase(shell);
  putBackChanges(shell);
  checkBranch(shell, again);

  const before = headCommit(shell);
  say("\n1/3  Scarico la nuova versione…", "\n1/3  Downloading the new version…");
  moveForward(shell, toMain, again);
  const now = headCommit(shell);
  const online = onlineCommit(shell, before);
  const newVersion = versionAt(shell, now);
  const oldVersion = online && versionAt(shell, online);

  if (online === now) {
    say(
      `\nQuesta cartella ha già la versione più recente (${newVersion}), ed è l'ultima messa online da qui.`,
      `\nThis folder already has the newest version (${newVersion}), and it is the last one put online from here.`,
    );
    warnAboutCopy(shell);
    const question = t(
      "La pubblico di nuovo su Cloudflare (per esempio se dopo ne hai messa online un'altra)? [s/N] ",
      "Deploy it to Cloudflare again (if you have put another one online since, for example)? [y/N] ",
    );
    if (!(await confirm(shell, question))) return;
  } else {
    if (now === before) sayWhatIsOnline(shell, online, now);
    const steps = showManualSteps(shell, oldVersion, newVersion);
    if (steps || (now === before && !online)) await acceptDeploy(shell);
  }

  installAndDeploy(shell, login);
  recordDeployed(shell, now);
  if (!oldVersion || newVersion === oldVersion) say(`\nFatto: One AI Memory ${newVersion} è online.`, `\nDone: One AI Memory ${newVersion} is online.`);
  else say(`\nFatto: One AI Memory è passato da ${oldVersion} a ${newVersion}.`, `\nDone: One AI Memory went from ${oldVersion} to ${newVersion}.`);
}

/** The commit online when this update began at `before`, or null when it isn't known. A folder taken back to an older version by hand may have been deployed by hand too. */
function onlineCommit(shell: Shell, before: string): string | null {
  const deployed = deployedCommit(shell);
  if (!deployed || deployed === before || !isAncestor(shell, before, deployed)) return deployed;
  forgetDeployed(shell);
  return null;
}

/** Why there is something to deploy in a folder that didn't move. */
function sayWhatIsOnline(shell: Shell, online: string | null, now: string): void {
  const t = translator(shell);
  const here = versionAt(shell, now);
  if (!online) {
    shell.log(t(`\nQuesta cartella ha la versione ${here}, ma non so se è quella online.`, `\nThis folder has version ${here}, but whether it is online isn't known.`));
    return warnAboutCopy(shell);
  }
  let [a, b] = [versionAt(shell, online), here];
  if (a === b) [a, b] = [`${a} (${online.slice(0, 7)})`, `${b} (${now.slice(0, 7)})`];
  shell.log(
    t(
      `\nL'ultima versione messa online da qui è la ${a}; questa cartella ha la ${b}: continuo da lì.`,
      `\nThe last version put online from here is ${a}; this folder has ${b}: going on from there.`,
    ),
  );
}

/** Shows the steps by hand on the way from the version online, or those of every version when it isn't known; false when there are none. */
function showManualSteps(shell: Shell, online: string | null, to: string): boolean {
  const t = translator(shell);
  const steps = manualSteps(readFileSync(join(shell.root, "CHANGELOG.md"), "utf8"), online ?? "0.0.0", to);
  if (!steps.length) return false;
  shell.log(
    online
      ? t("\nQuesto aggiornamento chiede dei passaggi a mano:", "\nThis update needs steps by hand:")
      : t(
          "\nPrima servono dei passaggi a mano, ognuno solo se la versione online è precedente alla sua:",
          "\nSteps to do by hand first, each only if the version online is older than its own:",
        ),
  );
  for (const { version, manual } of steps) shell.log(t(`  ${version ?? "Non ancora rilasciato"}: ${manual.it}`, `  ${version ?? "Not released yet"}: ${manual.en}`));
  return true;
}

/** Stops unless the owner says yes. */
async function acceptDeploy(shell: Shell): Promise<void> {
  const t = translator(shell);
  if (!(await confirm(shell, t("Installo e pubblico questa versione su Cloudflare? [s/N] ", "Install this version and deploy it to Cloudflare? [y/N] ")))) {
    throw new Stop(t("Non ho pubblicato niente: quando sei pronto, ripeti lo stesso comando.", "Nothing was deployed: when you are ready, run the same command again."));
  }
}

function installAndDeploy(shell: Shell, login: string | null): void {
  const t = translator(shell);
  shell.log(t("2/3  Installo le dipendenze…", "2/3  Installing the dependencies…"));
  if (!shell.run("npm", ["ci"], { stdio: "inherit" }).ok) {
    throw new Stop(
      t(
        "npm ci non è riuscito. Se Wrangler o Vite sono aperti in un altro terminale, chiudili e ripeti lo stesso comando.",
        "npm ci failed. If Wrangler or Vite are running in another terminal, stop them and run the same command again.",
      ),
    );
  }

  shell.log(t("3/3  Pubblico su Cloudflare…", "3/3  Deploying to Cloudflare…"));
  // npm passes what follows "--" to the last command of the script, wrangler deploy.
  const vars = ["INSTALL_SOURCE:terminal", ...(login ? [`OWNER_GITHUB_LOGIN:${login}`] : [])].flatMap((value) => ["--var", value]);
  if (!shell.run("npm", ["run", "deploy", "--", ...vars], { stdio: "inherit" }).ok) {
    throw new Stop(
      t("La pubblicazione non è riuscita: guarda l'errore qui sopra, poi ripeti lo stesso comando.", "The deploy failed: see the error above, then run the same command again."),
    );
  }
}

/** The version a commit holds. */
const versionAt = (shell: Shell, commit: string): string => (JSON.parse(runOrThrow(shell, "git", ["show", `${commit}:package.json`])) as { version: string }).version;

/** Says where to update from when this folder follows the owner's copy of the project. */
function warnAboutCopy(shell: Shell): void {
  const t = translator(shell);
  const remote = remoteAddress(shell);
  if (!remote || UPSTREAM.test(remote)) return;
  shell.log(
    t(
      `Questa cartella è un clone della tua copia del progetto (${remote}), che non riceve le nuove versioni così: aggiorna dall'interfaccia web, Impostazioni → Versione.`,
      `This folder is a clone of your copy of the project (${remote}), which doesn't get new versions this way: update from the web interface instead, Settings → Version.`,
    ),
  );
}

/** The address of the repository the current branch follows; empty when unknown. */
function remoteAddress(shell: Shell): string {
  const branch = shell.run("git", ["branch", "--show-current"]).out;
  const remote = shell.run("git", ["config", "--get", `branch.${branch}.remote`]).out || "origin";
  return shell.run("git", ["remote", "get-url", remote]).out;
}

/** Stops unless git works here. */
function checkClone(shell: Shell): void {
  const t = translator(shell);
  if (!shell.run("git", ["--version"]).ok) {
    throw new Stop(
      t(
        "Serve git, e deve essere nel PATH: installalo (https://git-scm.com), apri un nuovo terminale e ripeti lo stesso comando.",
        "git is needed, and must be on the PATH: install it (https://git-scm.com), open a new terminal and run the same command again.",
      ),
    );
  }
  // In English whatever the computer's language: the answer depends on git's words.
  const { ok, err } = shell.run("git", ["rev-parse", "--is-inside-work-tree"], { env: { LC_ALL: "C" } });
  if (ok) return;
  throw new Stop(
    /not a git repository/i.test(err)
      ? t(
          "Questa cartella non è un clone git del progetto: clona di nuovo il repository (git clone) e ripeti npm run update lì.",
          "This folder isn't a git clone of the project: clone the repository again (git clone) and run npm run update there.",
        )
      : t(
          `Git si rifiuta di lavorare in questa cartella:\n${err}\nQuando è risolto, ripeti lo stesso comando.`,
          `git refuses to work in this folder:\n${err}\nOnce that is settled, run the same command again.`,
        ),
  );
}

/** Stops in the middle of a rebase, as the one asked for when the folder has commits of its own: not all of them are back yet. */
function checkRebase(shell: Shell): void {
  const t = translator(shell);
  const open = ["rebase-merge", "rebase-apply"].some((name) => existsSync(resolve(shell.root, shell.run("git", ["rev-parse", "--git-path", name]).out)));
  if (!open) return;
  throw new Stop(
    t(
      "In questa cartella c'è un rebase non finito. Risolvi gli eventuali conflitti, aggiungi i file risolti (git add) e finiscilo con git rebase --continue, oppure annullalo con git rebase --abort. Poi ripeti lo stesso comando.",
      "A rebase isn't finished in this folder. Solve any conflicts, add the files you solved (git add) and finish it with git rebase --continue, or give it up with git rebase --abort. Then run the same command again.",
    ),
  );
}

/** Puts back the files that change on their own (scripts/local-changes.ts), and stops if the owner changed others. */
function putBackChanges(shell: Shell): void {
  const t = translator(shell);
  const git = (list: string[]) => shell.run("git", list);
  const { restore, mine } = sortLocalChanges(changedFiles(shell), (path) => {
    const committed = git(["show", `HEAD:${path}`]);
    let current: string | null = null;
    try {
      current = readFileSync(join(shell.root, path), "utf8");
    } catch {
      // Deleted.
    }
    return { committed: committed.ok ? committed.out : null, current };
  });
  if (mine.length) {
    const list = mine.map((path) => `  ${path}`).join("\n");
    throw new Stop(
      t(
        `Ci sono modifiche non salvate in git:\n${list}\nSalvale con un commit o mettile da parte (git stash), poi ripeti lo stesso comando.`,
        `There are changes not saved in git:\n${list}\nCommit them or set them aside (git stash), then run the same command again.`,
      ),
    );
  }
  for (const path of restore) {
    if (!git(["checkout", "HEAD", "--", path]).ok) throw new Stop(t(`Non riesco a ripristinare ${path}.`, `Can't put back ${path}.`));
    shell.log(
      path === "wrangler.jsonc"
        ? t(
            "Ho ripristinato wrangler.jsonc: conteneva solo l'id del KV che Wrangler ha aggiunto alla prima pubblicazione, che non serve.",
            "Put back wrangler.jsonc: it only had the KV id Wrangler added on the first deploy, which isn't needed.",
          )
        : t(
            `Ho ripristinato ${path}: npm lo riscrive quando la sua versione è diversa; npm ci lo usa così com'è.`,
            `Put back ${path}: npm rewrites it when its version differs; npm ci uses it as it is.`,
          ),
    );
  }
}

/** Stops unless this folder is on a branch that follows a remote one. */
function checkBranch(shell: Shell, again: string): void {
  const t = translator(shell);
  const git = (list: string[]) => shell.run("git", list);
  if (!git(["symbolic-ref", "--quiet", "HEAD"]).ok) {
    const here = headCommit(shell);
    // The next run finds the folder on a branch: it must know that this version may be online.
    if (here !== deployedCommit(shell)) forgetDeployed(shell);
    const version = versionAt(shell, here);
    // A new branch starts here, so it keeps what was committed here and is not past the newest release.
    const hasOwn = git(["rev-list", "--max-count=1", "HEAD", "--not", "--branches", "--remotes", "--tags"]).out !== "";
    const commands = hasBranch(shell, "main") && !hasOwn ? ["git switch main"] : [`git switch --create ${newBranch(shell)}`, ...commandsToFollowMain(shell)];
    throw new Stop(
      t(
        `Questa cartella è ferma su una sola versione (${version}), non su un ramo. Mettila su un ramo e ripeti l'aggiornamento:${toType(commands, again)}`,
        `This folder is on a single version (${version}), not on a branch. Put it on one and update again:${toType(commands, again)}`,
      ),
    );
  }
  if (!git(["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"]).ok) {
    const commands = commandsToFollowMain(shell);
    throw new Stop(
      t(
        `Il ramo attuale non segue nessun ramo remoto, quindi non so da dove scaricare la nuova versione. Fagli seguire main e ripeti l'aggiornamento:${toType(commands, again)}`,
        `The current branch doesn't track a remote branch, so there is nowhere to download the new version from. Make it follow main and update again:${toType(commands, again)}`,
      ),
    );
  }
}

const hasRef = (shell: Shell, ref: string): boolean => shell.run("git", ["show-ref", "--verify", "--quiet", ref]).ok;
const hasBranch = (shell: Shell, name: string): boolean => hasRef(shell, `refs/heads/${name}`);

/** A name no branch has here: main, or main-2 and so on. */
function newBranch(shell: Shell): string {
  let name = "main";
  for (let n = 2; hasBranch(shell, name); n++) name = `main-${n}`;
  return name;
}

/** What to type for the current branch to follow origin/main, which a clone made at a version doesn't know. */
const commandsToFollowMain = (shell: Shell): string[] => [
  ...(hasRef(shell, "refs/remotes/origin/main") ? [] : ["git remote set-branches --add origin main", "git fetch origin"]),
  "git branch --set-upstream-to=origin/main",
];

/** Commands to type, one per line, and this one after them. */
const toType = (commands: string[], again: string): string => [...commands, again].map((command) => `\n  ${command}`).join("");

/** Downloads and moves this folder to the newest release (or, with --main, to the newest commit), only ever forward. */
function moveForward(shell: Shell, toMain: boolean, again: string): void {
  const t = translator(shell);
  const git = (list: string[]) => shell.run("git", list, { stdio: "inherit" });
  // Without the older commits (git clone --depth) git can't tell which of two versions comes first.
  const older = shell.run("git", ["rev-parse", "--is-shallow-repository"]).out === "true" ? ["--unshallow"] : [];
  if (!git(["fetch", ...older, ...(toMain ? [] : ["--tags"])]).ok) {
    throw new Stop(
      t(
        "Non riesco a scaricare da GitHub: guarda il messaggio di git qui sopra (di solito basta controllare la connessione e riprovare).",
        "Can't download from GitHub: see git's message above (usually, check the connection and try again).",
      ),
    );
  }
  const release = toMain ? null : newestRelease(shell);
  const target = release ?? "@{u}";
  if (git(["merge", "--ff-only", "--quiet", target]).ok) return;
  if (hasOwnCommits(shell, target)) {
    const commands = toType([release ? `git rebase ${release}` : "git pull --rebase"], again);
    throw new Stop(
      t(
        `Non riesco ad aggiornare solo in avanti: questa cartella ha commit suoi. Mettili sopra la nuova versione, risolvi gli eventuali conflitti e ripeti l'aggiornamento:${commands}`,
        `Can't fast-forward: this folder has commits of its own. Put them on top of the new version, solve any conflicts and update again:${commands}`,
      ),
    );
  }
  // There were no edits before (putBackChanges): these are files git had already written.
  if (changedFiles(shell).length) {
    const commands = toType([`git reset --hard ${release ?? runOrThrow(shell, "git", ["rev-parse", "--short", target])}`], again);
    throw new Stop(
      t(
        `Git si è fermato a metà: alcuni file sono già quelli della nuova versione. Di solito un programma ne tiene aperto uno (è nel messaggio di git qui sopra): chiudilo, poi finisci così:${commands}`,
        `git stopped halfway: some files are already the new version's. Usually a program has one of them open (git's message above names it): close the program, then finish like this:${commands}`,
      ),
    );
  }
  throw new Stop(
    t(
      "Git non è riuscito a spostare questa cartella alla nuova versione: il suo messaggio è qui sopra. Quando è risolto, ripeti lo stesso comando.",
      "git couldn't move this folder to the new version: its message is above. Once that is settled, run the same command again.",
    ),
  );
}

/** Whether commits made here, which neither the target nor the branch followed has, are in the way of moving to the target. */
const hasOwnCommits = (shell: Shell, target: string): boolean =>
  !isAncestor(shell, target, "HEAD") && shell.run("git", ["rev-list", "--max-count=1", "HEAD", `^${target}`, "^@{u}"]).out !== "";

/** The tag of the newest release, never of a prerelease; null when there is none yet. */
function newestRelease(shell: Shell): string | null {
  const versions = shell.run("git", ["tag", "--list", "v*"]).out.split("\n").map((tag) => tag.slice(1)).filter(isReleaseVersion);
  const newest = versions.sort(compareVersions).at(-1);
  return newest ? `v${newest}` : null;
}
