# Contributing

Thanks for helping One AI Memory. The project is small on purpose: a Cloudflare Worker (`src/`) and a React interface (`web/`), with tests for everything the server does.

## Add a language

The interface ships in Italian and English. Every text lives in small dictionaries, one pair per area of the app:

| File | What it covers |
|---|---|
| `web/src/i18n/messages/app.*.ts` | Memory, proposals, connections, settings, sign-in |
| `web/src/i18n/messages/setup.*.ts` | The setup wizard |
| `web/src/i18n/messages/connect.*.ts` | "Connect an assistant" and the instructions for each AI app |

To add, say, Spanish (`es`):

1. Copy each `*.en.ts` file to `*.es.ts` and rename the exported constant (`appEn` → `appEs`, and so on).
2. Translate the values. Keep the keys as they are, and keep every `{placeholder}` and the `.one` / `.other` plural pairs.
   Translating only part of a file? Delete the keys you leave out and make the constant's type partial, or the type check fails: the copied type, `Record<keyof typeof appIt, string>`, asks for every key. Write `export const appEs: Partial<Record<keyof typeof appIt, string>> = { … }`, and likewise `Partial<Record<keyof typeof setupIt, string>>` for `setupEs` and `Partial<Record<keyof typeof connectIt, string>>` for `connectEs`.
3. Register the language in `web/src/i18n/index.ts`: add `{ code: "es", name: "Español" }` to `LANGUAGES`, add `"es"` to the `Lang` type, and add `es: { ...appEs, ...setupEs, ...connectEs }` to `DICTIONARIES`.
4. Check it: `npm run typecheck`, then `npm run demo` and switch the language in Settings.
5. Open a pull request.

A text you leave out falls back to English, so a partial translation still works. Product names (Claude, ChatGPT, Codex, GitHub), commands and file names stay as they are.

The server has a few texts of its own (the consent page an assistant opens, error messages, commit subjects) in `src/i18n.ts`, and the starter notes of a new memory in `src/templates.ts`. Those are in Italian and English only for now: adding a language there is welcome too, but not required.

## Develop

You need Node 22.18 or newer: the tests run the TypeScript files directly.

```sh
npm install
npm run check   # type checks, every test, the interface build and a dry-run deploy
npm run demo    # the real Worker with sample notes, no account: http://localhost:8790/login
```

The tests cover the server, the MCP protocol, the web API and the setup wizard, all against an in-memory GitHub that also plays the GitHub App. The demo has sample notes, proposals and connections. Each step of the setup wizard can be previewed at `http://localhost:8790/api/demo/setup/<step>` (`github`, `owner-missing`, `gone`, `wrong`, `failed`, `signin`, `repo`, `all`, `public`, `choose`, `profile`, `connect`); `http://localhost:8790/api/demo/app` goes back to the app. Everything lives in memory and resets on restart.

- **The MCP server in Cloudflare's runtime**, still with no account: `npm run smoke:worker` in one terminal, `npm run smoke:client` in another.
- **The real setup, locally:** put `OWNER_GITHUB_LOGIN=<your-username>` in a `.dev.vars` file and run `npm run dev` (Worker at `http://localhost:8787`). The wizard creates a separate GitHub App for the local address, `one-ai-memory-local-<your-username>`.
- **Live reload for the interface:** `npm run dev:web` in a second terminal serves it at `http://localhost:5173` and passes everything else to the Worker. After signing in you land on port 8787: open 5173 again, the session works there too.

## Project layout

```
claude.ai, ChatGPT, Codex, … ── OAuth ──▶ Worker /mcp ────────┬─▶ private GitHub App (your account only)
you, in the browser ───────── session ──▶ Worker / and /api ──┤
                                                              └─▶ private memory repo (Markdown)
```

| Path | What it does |
|---|---|
| `src/index.ts` | OAuth setup and routing: `/mcp` (OAuth-protected) → `mcp.ts`; `/oauth/*`, `/.well-known/*` → the OAuth library; `/api/setup`, `/setup/*` → `setup.ts`; `/authorize`, `/callback` → `auth.ts` (web sign-ins come back to `/callback` too, told apart by a cookie); `/login`, `/api/*` → `web.ts`; anything else → the interface's files |
| `src/env.ts` | The Worker's bindings and variables, and the connection scopes |
| `src/config.ts` | Where the configuration comes from (guided setup in KV, or manual secrets) and the reuse of GitHub App tokens |
| `src/githubapp.ts` | The GitHub App created from its manifest, RS256 JWT signing, installation tokens |
| `src/setup.ts`, `src/templates.ts` | The guided setup steps and the starter notes, in English and Italian |
| `src/auth.ts`, `src/html.ts`, `src/signin.ts` | The consent page for a new connection, the account check, and the GitHub sign-in shared with the web interface |
| `src/mcp.ts` | The stateless MCP endpoint: a new server per request, JSON responses, no Durable Objects |
| `src/tools.ts` | The 7 tools, the rules of use that `memory_context` returns, and file protection |
| `src/web.ts` | The web session and the interface's API (notes, search, history, proposals, connections, settings) |
| `src/proposals.ts` | Reads proposals and files approved rules in the right section, in both languages |
| `src/settings.ts`, `src/usage.ts` | Settings in KV, and each connection's last use |
| `src/store.ts` | Reads the whole memory at the latest commit with one tarball download, caches it in KV per commit, writes through the Contents API with version checks. File dates and authors come from GraphQL (200 files per request), cached per commit |
| `src/tar.ts`, `src/bytes.ts` | The reader for GitHub's tarballs, and byte helpers (UTF-8, base64, git blob ids) |
| `src/search.ts` | Accent- and case-insensitive keyword search |
| `src/guard.ts` | Checks on paths, sizes and sensitive data |
| `src/i18n.ts` | The server's texts (consent page, errors, commits) |
| `web/` | The interface (React and Vite): translations in `web/src/i18n/`, per-app instructions in `web/src/clients.ts` |
| `scripts/setup.mjs` | `npm run setup`: Cloudflare sign-in, build, deploy, then the guided setup |
| `test/` | Unit and end-to-end tests, against an in-memory GitHub and KV (`helpers.ts`); `smoke/` has the demo and the runtime smoke test |

## Limits

The memory is meant for a few thousand Markdown files. On the Workers free plan the practical limit is KV writes (1,000 a day), far above personal use. KV writes come from:

- the memory cache: one per new commit (including commits made on GitHub), plus one for file dates when the library opens;
- the GitHub App token: about once an hour at most;
- last use: at most once every 10 minutes per active connection;
- the OAuth library: when an assistant connects and when it renews its token (about hourly while in use);
- the web interface: two per sign-in, one per settings save, a few during setup.

## Ground rules

- Dependencies are pinned to exact versions published at least two weeks earlier.
- The interface stays calm: flat surfaces, no gradients, no glass, colors only from `web/src/styles/tokens.css` (they come from the design file in `design/`).
- Nothing an assistant writes may run in the page: Markdown never renders raw HTML, and the CSP in `web/public/_headers` stays strict.
- Never store secrets in the memory or in the repository. PNG files are never committed: README screenshots are WebP in `docs/screenshots/`, and the FigCraft and VectorCraft sources go through Git LFS.

Contributions are released under the project's [MIT License](LICENSE).
