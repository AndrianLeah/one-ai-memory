#!/usr/bin/env node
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
// Installed with the "Deploy to Cloudflare" button? Update from the web
// interface instead: Settings, Version.

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const UPSTREAM = /github\.com[:/]AndrianLeah\/one-ai-memory(\.git)?\/?$/i;
const it = (Intl.DateTimeFormat().resolvedOptions().locale || "").startsWith("it");
const say = (itText, enText) => console.log(it ? itText : enText);
const stop = (itText, enText) => {
  console.error(it ? itText : enText);
  process.exit(1);
};

function run(command, args, options = {}) {
  // npm is a .cmd file on Windows: it runs through cmd.exe (arguments are validated before).
  const [file, list] = process.platform === "win32" && command === "npm" ? [process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", command, ...args]] : [command, args];
  const result = spawnSync(file, list, { cwd: ROOT, encoding: "utf8", windowsHide: true, ...options });
  if (result.error) throw result.error;
  return { ok: result.status === 0, out: (result.stdout ?? "").trimEnd() };
}
const git = (args, options) => run("git", args, options);
const versionHere = () => JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version;

/** Asks a yes/no question; no terminal to answer counts as no. */
async function confirm(question) {
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const answer = await new Promise((resolve) => {
      rl.once("close", () => resolve(""));
      rl.question(question).then(resolve, () => resolve(""));
    });
    return /^(y|yes|s|si|sì)$/i.test(answer.trim());
  } finally {
    rl.close();
  }
}

/** [major, minor, patch] of a release tag (v1.2.3), or null. */
const tagVersion = (tag) => {
  const match = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(tag);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
};
const newer = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 18)) {
  stop(`Serve Node 22.18 o più recente (hai ${process.versions.node}).`, `Node 22.18 or newer is needed (you have ${process.versions.node}).`);
}

const args = process.argv.slice(2);
const toMain = args.includes("--main");
const login = (args.find((arg) => !arg.startsWith("-")) ?? "").trim().replace(/^@/, "");
if (args.some((arg) => arg.startsWith("-") && arg !== "--main")) stop("Uso: npm run update -- [nome-utente-github] [--main]", "Usage: npm run update -- [github-username] [--main]");
if (login && !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(login)) stop("Nome utente GitHub non valido.", "Invalid GitHub username.");

if (!git(["rev-parse", "--is-inside-work-tree"]).ok) {
  stop(
    "Questa cartella non è un clone git del progetto: clona di nuovo il repository (git clone) e ripeti npm run update lì.",
    "This folder isn't a git clone of the project: clone the repository again (git clone) and run npm run update there.",
  );
}

// Files changed in this folder. Two can change on their own (scripts/local-changes.mjs): put back as git has them.
const { sortLocalChanges } = await import("./local-changes.mjs");
const changedPaths = git(["diff", "HEAD", "--name-only"]).out.split("\n").filter(Boolean);
const readBoth = (path) => {
  const committed = git(["show", `HEAD:${path}`]);
  let current = null;
  try {
    current = readFileSync(join(ROOT, path), "utf8");
  } catch {
    current = null;
  }
  return { committed: committed.ok ? committed.out : null, current };
};
const { restore, mine } = sortLocalChanges(changedPaths, readBoth);
if (mine.length) {
  const list = mine.map((path) => `  ${path}`).join("\n");
  stop(
    `Ci sono modifiche non salvate in git:\n${list}\nSalvale con un commit o mettile da parte (git stash), poi ripeti npm run update.`,
    `There are changes not saved in git:\n${list}\nCommit them or set them aside (git stash), then run npm run update again.`,
  );
}
for (const path of restore) {
  if (!git(["checkout", "HEAD", "--", path]).ok) stop(`Non riesco a ripristinare ${path}.`, `Can't put back ${path}.`);
  if (path === "wrangler.jsonc") {
    say(
      "Ho ripristinato wrangler.jsonc: conteneva solo l'id del KV che Wrangler ha aggiunto alla prima pubblicazione, che non serve.",
      "Put back wrangler.jsonc: it only had the KV id Wrangler added on the first deploy, which isn't needed.",
    );
  } else {
    say(
      `Ho ripristinato ${path}: npm lo riscrive quando la sua versione è diversa; npm ci lo usa così com'è.`,
      `Put back ${path}: npm rewrites it when its version differs; npm ci uses it as it is.`,
    );
  }
}

if (!git(["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"]).ok) {
  stop(
    "Il ramo attuale non segue nessun ramo remoto, quindi non so da dove scaricare la nuova versione (git branch --set-upstream-to=origin/main).",
    "The current branch doesn't track a remote branch, so there is nowhere to download the new version from (git branch --set-upstream-to=origin/main).",
  );
}

const before = git(["rev-parse", "HEAD"]).out;
const oldVersion = versionHere();

say("\n1/3  Scarico la nuova versione…", "\n1/3  Downloading the new version…");
const cantMove = () =>
  stop(
    "\nNon riesco ad aggiornare solo in avanti: questa cartella ha commit suoi. Unisci a mano (git pull --rebase), risolvi gli eventuali conflitti, poi ripeti npm run update.",
    "\nCan't fast-forward: this folder has commits of its own. Merge by hand (git pull --rebase), solve any conflicts, then run npm run update again.",
  );
if (toMain) {
  if (!git(["pull", "--ff-only"], { stdio: "inherit" }).ok) cantMove();
} else {
  // Releases only: the newest v<x.y.z> tag, never unreleased commits of main.
  if (!git(["fetch", "--tags"], { stdio: "inherit" }).ok) {
    stop(
      "\nNon riesco a scaricare da GitHub: guarda il messaggio di git qui sopra (di solito basta controllare la connessione e riprovare).",
      "\nCan't download from GitHub: see git's message above (usually, check the connection and try again).",
    );
  }
  const tags = git(["tag", "--list", "v*"]).out.split("\n").filter((tag) => tagVersion(tag));
  const latest = tags.sort((a, b) => newer(tagVersion(b), tagVersion(a)))[0];
  if (latest) {
    if (!git(["merge", "--ff-only", "--quiet", latest], { stdio: "inherit" }).ok) cantMove();
  } else if (!git(["pull", "--ff-only"], { stdio: "inherit" }).ok) {
    // No release yet: the newest commit.
    cantMove();
  }
}
const newVersion = versionHere();

if (git(["rev-parse", "HEAD"]).out === before) {
  say(`\nHai già la versione più recente (${newVersion}).`, `\nYou already have the newest version (${newVersion}).`);
  const remote = git(["remote", "get-url", git(["config", "--get", `branch.${git(["branch", "--show-current"]).out}.remote`]).out || "origin"]).out;
  if (remote && !UPSTREAM.test(remote)) {
    say(
      `Questa cartella è un clone della tua copia del progetto (${remote}), che non riceve le nuove versioni così: aggiorna dall'interfaccia web, Impostazioni → Versione.`,
      `This folder is a clone of your copy of the project (${remote}), which doesn't get new versions this way: update from the web interface instead, Settings → Version.`,
    );
  }
  const again = await confirm(it ? "Pubblico di nuovo su Cloudflare comunque? [s/N] " : "Deploy it to Cloudflare again anyway? [y/N] ");
  if (!again) process.exit(0);
}

say("2/3  Installo le dipendenze…", "2/3  Installing the dependencies…");
if (!run("npm", ["ci"], { stdio: "inherit" }).ok) {
  stop(
    "\nnpm ci non è riuscito. Se Wrangler o Vite sono aperti in un altro terminale, chiudili e ripeti npm run update.",
    "\nnpm ci failed. If Wrangler or Vite are running in another terminal, stop them and run npm run update again.",
  );
}

say("3/3  Pubblico su Cloudflare…", "3/3  Deploying to Cloudflare…");
// npm passes what follows "--" to the last command of the script, wrangler deploy.
const vars = ["INSTALL_SOURCE:terminal", ...(login ? [`OWNER_GITHUB_LOGIN:${login}`] : [])].flatMap((value) => ["--var", value]);
if (!run("npm", ["run", "deploy", "--", ...vars], { stdio: "inherit" }).ok) {
  stop(
    "\nLa pubblicazione non è riuscita: guarda l'errore qui sopra, poi ripeti npm run update.",
    "\nThe deploy failed: see the error above, then run npm run update again.",
  );
}

if (newVersion === oldVersion) say(`\nFatto: One AI Memory ${newVersion} è online.`, `\nDone: One AI Memory ${newVersion} is online.`);
else say(`\nFatto: One AI Memory è passato da ${oldVersion} a ${newVersion}.`, `\nDone: One AI Memory went from ${oldVersion} to ${newVersion}.`);
