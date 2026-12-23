/**
 * What the web interface's tests share: an Italian memory in an in-memory
 * GitHub, KV and OAuth grant store, with the owner signed in. Each test file
 * calls `beforeEach(openMemory)`; the bindings below are then the new ones.
 */

import type { AuthProps } from "../src/env.ts";
import type { WebEnv } from "../src/env.ts";
import { handleMcp } from "../src/mcp.ts";
import type { SemanticDeps } from "../src/semantic/engine.ts";
import { createSession } from "../src/session.ts";
import { handleWeb } from "../src/web/index.ts";
import { callTool, FakeGitHub, FakeKV, mcpClient } from "./helpers.ts";

export const BASE = "https://memory.test";

interface FakeGrant {
  id: string;
  clientId: string;
  userId: string;
  scope: string[];
  metadata: Record<string, string>;
  createdAt: number;
}

export let github: FakeGitHub;
export let kv: FakeKV;
export let grants: FakeGrant[];
export let env: WebEnv;
/** The owner's session. */
export let cookie: string;
/** Search by meaning, for the tests that turn it on (a fake embedder instead of Workers AI). */
export let semantic: SemanticDeps | undefined;

export const useMemory = (files: Record<string, string>): void => void (github = new FakeGitHub(files));
export const useSemantic = (deps: SemanticDeps | undefined): void => void (semantic = deps);

export const PROPOSALS = `# Proposte di regole

Formato di ogni proposta: …

### 2026-12-02 · ChatGPT

- Regola: Quando scrivi codice per i miei progetti, usa TypeScript invece di JavaScript
- Dove: \`context.md\`
- Quando si applica: ogni volta che scrivi codice
- Perché: i progetti attivi sono in TypeScript

### 2026-12-03 · Claude lavoro

Rispondi in modo conciso: prima la risposta, poi i dettagli.
`;

export async function openMemory(): Promise<void> {
  // No wizard installation: the file names (progetti/, proposte.md) give the memory's language.
  useMemory({
    "context.md": "# Chi sono\n\n## Regole globali\n\nValgono ovunque.\n\n- Rispondi in italiano.\n\n## Progetti attivi\n\n- String Tuner\n",
    "progetti/string-tuner.md": "# String Tuner\n\nAccordatore.\n",
    "proposte.md": PROPOSALS,
  });
  kv = new FakeKV();
  grants = [];
  env = {
    PUBLIC_URL: BASE,
    MEMORY_REPO: github.repo,
    MEMORY_BRANCH: "main",
    GITHUB_TOKEN: github.token,
    ALLOWED_GITHUB_USER_ID: "42",
    GITHUB_CLIENT_ID: "client",
    GITHUB_CLIENT_SECRET: "secret",
    OAUTH_KV: kv,
    OAUTH_PROVIDER: {
      listUserGrants: async (userId: string) => ({ items: grants.filter((g) => g.userId === userId) as never[] }),
      revokeGrant: async (grantId: string, userId: string) => {
        grants = grants.filter((g) => !(g.id === grantId && g.userId === userId));
      },
    },
  };
  cookie = (await createSession(env, { id: "42", login: "me" })).split(";")[0]!;
}

export async function web(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const init: RequestInit = { method, headers: { Cookie: cookie, "Sec-Fetch-Site": "same-origin", ...headers } };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
    (init.headers as Record<string, string>)["Content-Type"] = "application/json";
  }
  const response = await handleWeb(new Request(`${BASE}${path}`, init), env, { fetch: github.fetch, semantic });
  const data = response.headers.get("Content-Type")?.includes("json") ? ((await response.json()) as Record<string, any>) : {};
  return { status: response.status, data, headers: response.headers };
}

export async function readFile(path: string) {
  return (await web("GET", `/api/file?path=${encodeURIComponent(path)}`)).data as { content: string; version: string };
}

/** One tool call by an assistant the owner let write. */
export async function mcpCall(name: string, args: Record<string, unknown>, props: Partial<AuthProps> = {}) {
  const who: AuthProps = { githubId: "42", login: "me", label: "Claude lavoro", clientName: "Claude", ...props };
  const auth = { props: who, scope: ["memory:read", "memory:write"] };
  const client = await mcpClient((request) => handleMcp(request, env, auth, { fetch: github.fetch, semantic }));
  try {
    return await callTool(client, name, args);
  } finally {
    await client.close();
  }
}
