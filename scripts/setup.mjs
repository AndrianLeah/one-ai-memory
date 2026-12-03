#!/usr/bin/env node
// One command to put One AI Memory online from a local clone, for those who do
// not use the "Deploy to Cloudflare" button: signs in to Cloudflare in the
// browser, builds, deploys, then opens the setup wizard. Run: npm run setup
//
// Optional: npm run setup -- <your-github-username>
//
// The deploy sets INSTALL_SOURCE to "terminal": Settings then says to update with
// npm run update (there is no copy of the project on GitHub to update with one click).
// Wrangler writes the id of the KV namespace it creates into wrangler.jsonc; it isn't
// needed afterwards, so the file is put back as git has it and `git pull` keeps working.

import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const it = (Intl.DateTimeFormat().resolvedOptions().locale || "").startsWith("it");
const say = (itText, enText) => console.log(it ? itText : enText);

function run(command, args, options = {}) {
  // npx is a .cmd file on Windows: it runs through cmd.exe (arguments are validated before).
  const [file, list] = process.platform === "win32" ? [process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", command, ...args]] : [command, args];
  const result = spawnSync(file, list, { encoding: "utf8", windowsHide: true, ...options });
  if (result.error) throw result.error;
  return result;
}
const git = (args) => spawnSync("git", args, { cwd: ROOT, encoding: "utf8", windowsHide: true });

/** wrangler.jsonc as git has it, when this is a clone and the file has no change of its own; else null. */
function committedWrangler() {
  const clean = git(["diff", "--quiet", "HEAD", "--", "wrangler.jsonc"]);
  if (clean.error || clean.status !== 0) return null;
  const shown = git(["show", "HEAD:wrangler.jsonc"]);
  return shown.error || shown.status !== 0 ? null : shown.stdout;
}

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 18)) {
  say(`Serve Node 22.18 o più recente (hai ${process.versions.node}).`, `Node 22.18 or newer is needed (you have ${process.versions.node}).`);
  process.exit(1);
}

let login = (process.argv[2] ?? "").trim().replace(/^@/, "");
if (!login) {
  const rl = createInterface({ input: stdin, output: stdout });
  login = (await rl.question(it ? "Il tuo nome utente GitHub: " : "Your GitHub username: ")).trim().replace(/^@/, "");
  rl.close();
}
if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(login)) {
  say("Nome utente GitHub non valido.", "Invalid GitHub username.");
  process.exit(1);
}

say("\n1/3  Accesso a Cloudflare…", "\n1/3  Signing in to Cloudflare…");
// With --json, whoami exits non-zero when not signed in.
if (run("npx", ["wrangler", "whoami", "--json"]).status !== 0) {
  if (run("npx", ["wrangler", "login"], { stdio: "inherit" }).status !== 0) process.exit(1);
}

say("2/3  Preparo l'interfaccia…", "2/3  Building the interface…");
if (run("npx", ["vite", "build"], { stdio: "inherit" }).status !== 0) process.exit(1);

say("3/3  Pubblico su Cloudflare…", "3/3  Deploying to Cloudflare…");
const wranglerBefore = committedWrangler();
// Wrangler stays interactive (it may ask which account to use, or to register a
// workers.dev subdomain) and writes the deployed addresses to an ND-JSON file.
const outputFile = join(tmpdir(), `oam-deploy-${process.pid}.ndjson`);
rmSync(outputFile, { force: true });
const deploy = run("npx", ["wrangler", "deploy", "--var", `OWNER_GITHUB_LOGIN:${login}`, "--var", "INSTALL_SOURCE:terminal"], {
  stdio: "inherit",
  env: { ...process.env, WRANGLER_OUTPUT_FILE_PATH: outputFile },
});
let targets = [];
try {
  const entries = readFileSync(outputFile, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
  targets = entries.findLast((entry) => entry.type === "deploy")?.targets ?? [];
} catch {}
rmSync(outputFile, { force: true });
if (deploy.status !== 0) process.exit(1);

// Wrangler wrote the new KV namespace's id into wrangler.jsonc: put the file back as git has it.
if (wranglerBefore !== null) {
  try {
    const { onlyProvisionedIds } = await import("./local-changes.mjs");
    const changed = git(["diff", "--quiet", "HEAD", "--", "wrangler.jsonc"]).status === 1;
    const now = readFileSync(join(ROOT, "wrangler.jsonc"), "utf8");
    if (changed && onlyProvisionedIds(wranglerBefore, now) && git(["checkout", "HEAD", "--", "wrangler.jsonc"]).status === 0) {
      say(
        "Ho ripristinato wrangler.jsonc: l'id del KV che Wrangler ci ha scritto non serve per le prossime pubblicazioni.",
        "Put back wrangler.jsonc: the KV id Wrangler wrote into it isn't needed for later deploys.",
      );
    }
  } catch {
    // Left as it is: npm run update puts it back too.
  }
}

// Targets are strings: "https://<name>.<subdomain>.workers.dev", routes, "schedule: …".
const urls = targets.filter((target) => /^https:\/\/[a-z0-9.-]+$/i.test(target));
const url = urls.find((target) => target.endsWith(".workers.dev")) ?? urls[0];
if (!url) {
  say("\nFatto. Apri nel browser l'indirizzo del Worker mostrato da Wrangler qui sopra per completare l'installazione.", "\nDone. Open the Worker's address shown by Wrangler above in your browser to finish the setup.");
  process.exit(0);
}
say(`\nFatto! Completa l'installazione nel browser: ${url}`, `\nDone! Finish the setup in your browser: ${url}`);
const opener = process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
spawnSync(opener[0], opener[1], { stdio: "ignore" });
