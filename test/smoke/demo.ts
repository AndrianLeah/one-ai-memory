/**
 * Local demo of the web interface in the real Workers runtime, with sample
 * notes, connections and history, and no account or secret: GitHub, KV and
 * the OAuth grant store are in memory. Never deployed.
 *   npm run demo   then open http://localhost:8790/login
 *
 * The setup wizard can be previewed too, one step at a time:
 *   http://localhost:8790/api/demo/setup/<step>   github, owner-missing, gone, wrong, failed,
 *                                             signin, repo, all, public, choose, profile, connect
 *   http://localhost:8790/api/demo/app        back to the configured app
 */

import type { Env } from "../../src/env.ts";
import { handleMcp } from "../../src/mcp.ts";
import { handleSetup, isSetupRoute } from "../../src/setup.ts";
import { createSession, handleWeb, isWebRoute, type WebEnv } from "../../src/web.ts";
import { FakeGitHub, FakeKV } from "../helpers.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const at = (msAgo: number) => new Date(Date.now() - msAgo).toISOString().replace(/\.\d+Z$/, "Z");
const via = (subject: string, label: string, client: string) => `${subject}\n\nvia: ${label} · ${client}`;

const github = new FakeGitHub();
const kv = new FakeKV();

function commit(path: string, content: string, msAgo: number, message: string, author: string): void {
  github.now = at(msAgo);
  github.externalEdit(path, content, message, author);
}

const CONTEXT = `# Chi sono

- Nome: Andrea
- Lavoro: sviluppatore di app mobili e web
- Lingua delle risposte: italiano

## Regole globali

Valgono per ogni assistente e ogni conversazione.

- Rispondi in italiano. Perché: è la mia lingua di lavoro.
- Non salvare dati sensibili nella memoria.
- Prima di proporre codice, leggi le regole del progetto.

## Progetti attivi

- [String Tuner](progetti/string-tuner.md): calibrazione del microfono su Android.
- [Plant Care](progetti/plant-care.md): promemoria delle annaffiature.

## Mappa della memoria

| Cosa | Dove |
|---|---|
| Chi sono, regole globali | \`context.md\` (lo modifico solo io) |
| Un progetto | \`progetti/<nome>.md\` |
| Lezioni riusabili | \`lezioni.md\` |
| Proposte di regole | \`proposte.md\` |
`;

const TUNER = `# String Tuner

Un accordatore per chitarra e basso, preciso al centesimo, per Android e per il web.

## Regole del progetto

- Usa pnpm, non npm. Quando: installazione e build. Perché: il lockfile è pnpm.
- Le frequenze di riferimento stanno in \`src/tuning.ts\`. Quando: modifiche alle accordature.

## Stato

Il rilevamento del pitch è completo e testato su desktop. Manca la calibrazione del microfono su Android, dove il segnale arriva in ritardo.

> **Nota di Claude Code:** il ritardo misurato va da 35 a 48 ms secondo il dispositivo: conviene calibrarlo all'avvio.

## Prossimi passi

- [x] Test su Pixel 8 e Galaxy S24
- [ ] Calibrare il ritardo del microfono su Android
- [ ] Pubblicare la beta sul Play Store
`;

const proposals = () => `# Proposte di regole

Gli assistenti non possono modificare \`context.md\`: quando una regola globale andrebbe aggiunta o cambiata, la propongono qui.

### ${at(3 * HOUR).slice(0, 10)} · ChatGPT

- Regola: Quando scrivi codice per i miei progetti, usa TypeScript invece di JavaScript
- Dove: \`context.md\`
- Quando si applica: ogni volta che scrivi codice
- Perché: i progetti attivi sono in TypeScript

### ${at(DAY).slice(0, 10)} · Claude lavoro

- Regola: Rispondi in modo conciso: prima la risposta, poi i dettagli solo se servono
- Quando si applica: sempre
`;


interface DemoGrant {
  id: string;
  clientId: string;
  userId: string;
  scope: string[];
  metadata: Record<string, string>;
  createdAt: number;
}

let grants: DemoGrant[] = [];

/** Workers freeze the clock outside requests: the sample data is created on the first one. */
let seeded = false;
function seed(): void {
  if (seeded) return;
  seeded = true;
  github.tokenExpiration = new Date(Date.now() + 12 * DAY).toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC");
  commit("context.md", CONTEXT, 40 * DAY, "Prima versione della memoria", "Andrea");
  commit("progetti/_modello.md", "# Nome del progetto\n\nUna riga su cosa fa.\n\n## Regole del progetto\n\n## Stato\n\n## Prossimi passi\n", 40 * DAY, "Modello di progetto", "Andrea");
  commit("progetti/string-tuner.md", TUNER.replace("\n## Regole del progetto\n\n- Usa pnpm, non npm. Quando: installazione e build. Perché: il lockfile è pnpm.\n", "\n## Regole del progetto\n"), 6 * DAY, via("Crea la scheda del progetto", "ChatGPT", "ChatGPT"), "ChatGPT");
  commit("lezioni.md", "# Lezioni imparate\n\n### 2026-11-20 · Claude Code\n\nAudioRecord su Android: il buffer minimo non basta, usa il doppio.\n\n### 2026-11-28 · ChatGPT\n\nGradle: svuota la cache dopo aver cambiato la versione del JDK.\n", 5 * DAY, via("Aggiunge una lezione su Gradle", "ChatGPT", "ChatGPT"), "ChatGPT");
  commit("progetti/one-ai-memory.md", "# One AI Memory\n\nUna memoria condivisa per tutti gli assistenti AI.\n\n## Stato\n\nServer MCP e interfaccia web pronti.\n", 3 * DAY, via("Aggiorna lo stato", "Claude personale", "Claude"), "Claude personale");
  commit("diario/2026-12.md", "# Diario di dicembre\n\n### 2026-12-01 · Claude lavoro\n\nSessione sul microfono di String Tuner.\n", 2 * DAY, via("Note di sessione", "Claude lavoro", "Claude"), "Claude lavoro");
  commit("progetti/string-tuner.md", TUNER.replace("\n> **Nota di Claude Code:** il ritardo misurato va da 35 a 48 ms secondo il dispositivo: conviene calibrarlo all'avvio.\n", "\n"), 2 * DAY, via("Aggiunge la regola su pnpm", "ChatGPT", "ChatGPT"), "ChatGPT");
  commit("progetti/string-tuner.md", TUNER.replace("- [x] Test", "- [ ] Test"), DAY + 3 * HOUR, via("Aggiunge la nota sul ritardo", "Claude Code", "claude-code"), "Claude Code");
  commit("progetti/plant-care.md", "# Plant Care\n\nPromemoria per annaffiare le piante, con foto e calendario.\n\n## Regole del progetto\n\n- Usa Expo per le build. Perché: serve anche iOS.\n\n## Stato\n\nIn pausa fino a gennaio.\n", DAY + 2 * HOUR, via("Mette in pausa il progetto", "ChatGPT", "ChatGPT"), "ChatGPT");
  commit("proposte.md", proposals(), 3 * HOUR, via("Propone una regola su TypeScript", "ChatGPT", "ChatGPT"), "ChatGPT");
  commit("progetti/string-tuner.md", TUNER, 2 * HOUR, via("Aggiorna lo stato dopo i test", "Claude lavoro", "Claude"), "Claude lavoro");
  github.now = at(0);
  grants = [
    ["g1", "Claude lavoro", "Claude", true, 2 * 60_000, [1, 0, 2, 3, 1, 2, 4, 1, 2, 5, 6, 3, 7, 8]],
    ["g2", "Claude personale", "Claude", true, DAY, [0, 1, 2, 0, 1, 2, 0, 0, 1, 2, 0, 1, 0, 0]],
    ["g3", "ChatGPT", "ChatGPT", true, 3 * HOUR, [1, 2, 3, 3, 2, 4, 3, 5, 4, 5, 6, 4, 6, 0]],
    ["g4", "Gemini CLI", "gemini-cli", false, 3 * DAY, [0, 1, 0, 2, 1, 0, 2, 1, 0, 1, 2, 0, 0, 0]],
    ["g5", "Claude Code", "claude-code", true, 5 * 60_000, [2, 3, 4, 3, 5, 6, 4, 6, 7, 5, 7, 8, 6, 0]],
  ].map(([id, label, clientName, write, lastAgo, days]) => {
    const connectionId = `conn-${id}`;
    const record: Record<string, number> = {};
    (days as number[]).forEach((count, i) => {
      if (count) record[new Date(Date.now() - (13 - i) * DAY).toISOString().slice(0, 10)] = count;
    });
    void kv.put(`usage:v1:${connectionId}`, JSON.stringify({ last: at(lastAgo as number), days: record }));
    return {
      id: id as string,
      clientId: `client-${id}`,
      userId: "42",
      scope: write ? ["memory:read", "memory:write"] : ["memory:read"],
      metadata: { label: label as string, clientName: clientName as string, connectionId },
      createdAt: Math.floor((Date.now() - 20 * DAY) / 1000),
    };
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    seed();
    const demoEnv: WebEnv = {
      PUBLIC_URL: url.origin,
      MEMORY_REPO: github.repo,
      MEMORY_BRANCH: "main",
      GITHUB_TOKEN: github.token,
      ALLOWED_GITHUB_USER_ID: "42",
      GITHUB_CLIENT_ID: "demo",
      GITHUB_CLIENT_SECRET: "demo",
      OAUTH_KV: kv,
      OAUTH_PROVIDER: {
        listUserGrants: async (userId: string) => ({ items: grants.filter((g) => g.userId === userId) as never[] }),
        revokeGrant: async (grantId: string) => {
          grants = grants.filter((g) => g.id !== grantId);
        },
      },
    };
    // While a wizard step is previewed, the wizard's requests (sign-in included) are answered by the preview.
    const wizard = demoWizard(request, url);
    if (wizard) return wizard;
    if (url.pathname === "/login") {
      // The demo skips GitHub: one click signs in as the allowed account.
      const headers = new Headers({ Location: "/" });
      headers.append("Set-Cookie", await createSession(demoEnv, { id: "42", login: "andrea" }));
      return new Response(null, { status: 302, headers });
    }
    if (isSetupRoute(url.pathname)) return handleSetup(request, demoEnv, { fetch: github.fetch });
    if (isWebRoute(request)) return handleWeb(request, demoEnv, { fetch: github.fetch });
    if (url.pathname === "/mcp") {
      return handleMcp(
        request,
        demoEnv,
        { props: { githubId: "42", login: "andrea", label: "Demo", clientName: "demo", connectionId: "conn-g1" }, scope: ["memory:read", "memory:write"] },
        { fetch: github.fetch },
      );
    }
    return env.ASSETS ? env.ASSETS.fetch(request) : new Response("Run `vite build` first.", { status: 500 });
  },
};

// ---- setup wizard preview ------------------------------------------------------------

const WIZARD_STEPS = ["github", "owner-missing", "gone", "wrong", "failed", "signin", "repo", "all", "public", "choose", "profile", "connect"] as const;
type WizardStep = (typeof WIZARD_STEPS)[number];

/** Steps the server reports with an address instead of a status: the wizard shows them on step 1. */
const BY_ADDRESS: Partial<Record<WizardStep, string>> = {
  wrong: "/?setup=wrong_account&app=one-ai-memory-andrea&account=andrea-work&type=User",
  failed: "/?setup=failed",
};

function wizardStatus(step: WizardStep, origin: string) {
  const firstStep = ["owner-missing", "gone", "wrong", "failed"].includes(step);
  const shown = firstStep ? "github" : step === "public" || step === "choose" || step === "all" ? "repo" : step;
  const signedIn = !["github", "signin"].includes(shown);
  return {
    mode: "wizard",
    step: shown,
    signedIn,
    ownerLogin: step === "owner-missing" ? null : "andrea",
    ownerMissing: step === "owner-missing",
    lang: signedIn ? "it" : null,
    mcpUrl: `${origin}/mcp`,
    newRepoUrl: "https://github.com/new?name=memoria-ai&visibility=private&owner=%40me",
    installUrl: signedIn ? "https://github.com/apps/one-ai-memory-andrea/installations/new" : null,
    installationUrl: signedIn && step !== "repo" ? "https://github.com/settings/installations/7" : null,
    app: signedIn ? { name: "one-ai-memory-andrea", htmlUrl: "https://github.com/apps/one-ai-memory-andrea" } : null,
    repo: step === "profile" || step === "connect" ? "andrea/memoria-ai" : null,
    repoCandidates: step === "choose" ? ["andrea/memoria-ai", "andrea/appunti"] : [],
    publicRepos: step === "public" ? ["andrea/memoria-ai"] : [],
    error: step === "public" ? "repo_public" : step === "all" ? "all_repos" : step === "gone" ? "app_gone" : null,
  };
}

/** Answers the wizard's requests while a preview step is chosen (cookie demo-setup). */
function demoWizard(request: Request, url: URL): Response | null {
  const redirect = (cookie: string, location = "/") =>
    new Response(null, { status: 302, headers: { Location: location, "Set-Cookie": `${cookie}; Path=/; SameSite=Lax` } });
  const chosen = /^\/api\/demo\/setup\/([\w-]+)$/.exec(url.pathname)?.[1] as WizardStep | undefined;
  if (chosen && WIZARD_STEPS.includes(chosen)) return redirect(`demo-setup=${chosen}`, BY_ADDRESS[chosen]);
  if (url.pathname === "/api/demo/app") return redirect("demo-setup=; Max-Age=0");
  const step = /(?:^|;\s*)demo-setup=([\w-]+)/.exec(request.headers.get("Cookie") ?? "")?.[1] as WizardStep | undefined;
  if (!step || !WIZARD_STEPS.includes(step)) return null;
  const next = (to: string) => Response.json({ ok: true }, { headers: { "Set-Cookie": `demo-setup=${to}; Path=/; SameSite=Lax` } });
  switch (`${request.method} ${url.pathname}`) {
    case "GET /api/setup":
      return Response.json(wizardStatus(step, url.origin));
    case "POST /api/setup/github":
      return Response.json({ action: "https://github.com/settings/apps/new?state=demo", manifest: "{}" });
    case "POST /api/setup/recheck":
    case "POST /api/setup/repo":
      return next("profile");
    case "POST /api/setup/profile":
      return next("connect");
    case "POST /api/setup/finish":
      return new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json", "Set-Cookie": "demo-setup=; Path=/; Max-Age=0; SameSite=Lax" },
      });
    case "GET /login":
      return redirect("demo-setup=repo");
  }
  return null;
}
