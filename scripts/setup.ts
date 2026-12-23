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

import { readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { headCommit, recordDeployed } from "./deployed.ts";
import { onlyProvisionedIds } from "./local-changes.ts";
import { localShell, parseLogin, type Shell, Stop, translator } from "./shell.ts";

/** wrangler.jsonc as git has it, when this is a clone and the file has no change of its own; else null. */
function committedWrangler(shell: Shell): string | null {
  if (!shell.run("git", ["diff", "--quiet", "HEAD", "--", "wrangler.jsonc"]).ok) return null;
  const shown = shell.run("git", ["show", "HEAD:wrangler.jsonc"]);
  return shown.ok ? shown.out : null;
}

/** Whether wrangler.jsonc, which only gained the new KV namespace's id, was put back as git has it. */
function restoreWrangler(shell: Shell, before: string | null): boolean {
  if (before === null || shell.run("git", ["diff", "--quiet", "HEAD", "--", "wrangler.jsonc"]).ok) return false;
  const now = readFileSync(join(shell.root, "wrangler.jsonc"), "utf8");
  return onlyProvisionedIds(before, now) && shell.run("git", ["checkout", "HEAD", "--", "wrangler.jsonc"]).ok;
}

/** The Worker's address in the file Wrangler writes about a deploy (ND-JSON), or null. */
function deployedAddress(outputFile: string): string | null {
  let targets: string[] = [];
  try {
    const entries = readFileSync(outputFile, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line) as { type: string; targets?: string[] });
    targets = entries.findLast((entry) => entry.type === "deploy")?.targets ?? [];
  } catch {
    // No such file: Wrangler has shown the address itself.
  }
  // Targets are "https://<name>.<subdomain>.workers.dev", routes, "schedule: …".
  const urls = targets.filter((target) => /^https:\/\/[a-z0-9.-]+$/i.test(target));
  return urls.find((target) => target.endsWith(".workers.dev")) ?? urls[0] ?? null;
}

function openInBrowser(shell: Shell, url: string): void {
  const openers: Partial<Record<NodeJS.Platform, [string, string[]]>> = { win32: ["cmd", ["/c", "start", "", url]], darwin: ["open", [url]] };
  const [command, args] = openers[process.platform] ?? ["xdg-open", [url]];
  shell.run(command, args, { stdio: "ignore" });
}

export async function main(args: string[], shell: Shell = localShell()): Promise<void> {
  const t = translator(shell);
  const say = (it: string, en: string) => shell.log(t(it, en));

  const login = parseLogin(args[0] || (await shell.ask(t("Il tuo nome utente GitHub: ", "Your GitHub username: "))));
  if (!login) throw new Stop(t("Nome utente GitHub non valido.", "Invalid GitHub username."));

  say("\n1/3  Accesso a Cloudflare…", "\n1/3  Signing in to Cloudflare…");
  // With --json, whoami fails when not signed in.
  if (!shell.run("npx", ["wrangler", "whoami", "--json"]).ok && !shell.run("npx", ["wrangler", "login"], { stdio: "inherit" }).ok) {
    throw new Stop(t("L'accesso a Cloudflare non è riuscito: ripeti npm run setup.", "Signing in to Cloudflare failed: run npm run setup again."));
  }

  say("2/3  Preparo l'interfaccia…", "2/3  Building the interface…");
  if (!shell.run("npx", ["vite", "build"], { stdio: "inherit" }).ok) {
    throw new Stop(t("La preparazione non è riuscita: guarda l'errore qui sopra.", "The build failed: see the error above."));
  }

  say("3/3  Pubblico su Cloudflare…", "3/3  Deploying to Cloudflare…");
  const wranglerBefore = committedWrangler(shell);
  // Wrangler stays interactive (it may ask which account to use, or to register a
  // workers.dev subdomain) and writes the deployed addresses to an ND-JSON file.
  const outputFile = join(tmpdir(), `oam-deploy-${process.pid}.ndjson`);
  rmSync(outputFile, { force: true });
  const deploy = shell.run("npx", ["wrangler", "deploy", "--var", `OWNER_GITHUB_LOGIN:${login}`, "--var", "INSTALL_SOURCE:terminal"], {
    stdio: "inherit",
    env: { WRANGLER_OUTPUT_FILE_PATH: outputFile },
  });
  const url = deployedAddress(outputFile);
  rmSync(outputFile, { force: true });
  if (!deploy.ok) throw new Stop(t("La pubblicazione non è riuscita: guarda l'errore qui sopra.", "The deploy failed: see the error above."));

  recordDeployed(shell, headCommit(shell));
  if (restoreWrangler(shell, wranglerBefore)) {
    say(
      "Ho ripristinato wrangler.jsonc: l'id del KV che Wrangler ci ha scritto non serve per le prossime pubblicazioni.",
      "Put back wrangler.jsonc: the KV id Wrangler wrote into it isn't needed for later deploys.",
    );
  }

  if (!url) {
    say(
      "\nFatto. Apri nel browser l'indirizzo del Worker mostrato da Wrangler qui sopra per completare l'installazione.",
      "\nDone. Open the Worker's address shown by Wrangler above in your browser to finish the setup.",
    );
    return;
  }
  say(`\nFatto! Completa l'installazione nel browser: ${url}`, `\nDone! Finish the setup in your browser: ${url}`);
  openInBrowser(shell, url);
}
