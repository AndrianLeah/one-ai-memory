#!/usr/bin/env node
// One command to put One AI Memory online from a local clone, for those who do
// not use the "Deploy to Cloudflare" button: signs in to Cloudflare in the
// browser, builds, deploys, then opens the setup wizard. Run: npm run setup
//
// Optional: npm run setup -- <your-github-username>

import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const it = (Intl.DateTimeFormat().resolvedOptions().locale || "").startsWith("it");
const say = (itText, enText) => console.log(it ? itText : enText);

function run(command, args, options = {}) {
  // npx is a .cmd file on Windows: it needs a shell. Arguments are validated before.
  const result = spawnSync(command, args, { shell: process.platform === "win32", encoding: "utf8", ...options });
  if (result.error) throw result.error;
  return result;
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
// Wrangler stays interactive (it may ask which account to use, or to register a
// workers.dev subdomain) and writes the deployed addresses to an ND-JSON file.
const outputFile = join(tmpdir(), `oam-deploy-${process.pid}.ndjson`);
rmSync(outputFile, { force: true });
const deploy = run("npx", ["wrangler", "deploy", "--var", `OWNER_GITHUB_LOGIN:${login}`], {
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
