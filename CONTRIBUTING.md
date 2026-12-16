# Contributing

Thanks for helping One AI Memory. The project is small on purpose: a Cloudflare Worker (`src/`) and a React interface (`web/`), with tests for everything the server does.

## Add a language

One AI Memory ships in nine languages, for the interface and for the memory itself. Italian is the original and English the fallback; in the browser, every other language loads only when someone chooses it. The interface's texts live in small dictionaries, one file per area of the app and language:

| File | What it covers |
|---|---|
| `web/src/i18n/messages/app.*.ts` | Memory, proposals, connections, settings, sign-in |
| `web/src/i18n/messages/setup.*.ts` | The setup wizard |
| `web/src/i18n/messages/connect.*.ts` | "Connect an assistant" and the instructions for each AI app |

To add, say, Dutch (`nl`):

1. Copy each `*.en.ts` file to `*.nl.ts` and rename the exported constant (`appEn` → `appNl`, and so on).
2. Translate the values. Keep the keys as they are, and keep every `{placeholder}` and the `.one` / `.other` plural pairs.
   Translating only part of a file? Delete the keys you leave out and make the constant's type partial, or the type check fails: the copied type, `Record<keyof typeof appIt, string>`, asks for every key. Write `export const appNl: Partial<Record<keyof typeof appIt, string>> = { … }`, and likewise `Partial<Record<keyof typeof setupIt, string>>` for `setupNl` and `Partial<Record<keyof typeof connectIt, string>>` for `connectNl`.
3. Register the language in `web/src/i18n/index.ts`: add `{ code: "nl", name: "Nederlands" }` to `LANGUAGES`, in the list's order. Its files are found and loaded by their names.
4. Give the memory its words: add the language to `MEMORY_LANGS` and `LAYOUTS` in `src/layouts.ts` (folder and file names, the section headings and proposal labels the server reads), and write its starter notes in `src/memory/nl.ts` (copy `en.ts`), using exactly those words.
5. Translate the server's texts (the consent page, errors, commit subjects): copy `src/messages/es.ts` to `src/messages/nl.ts`, and add it to `MESSAGES` in `src/i18n.ts`.
6. Check it: `npm run typecheck`, `npm test` (`test/i18n.test.ts` checks the keys, the `{placeholders}` and that every part is registered; `test/languages.test.ts` checks that the server reads back a memory in the language), then `npm run demo` and choose the language in Settings.
7. Open a pull request.

A text you leave out falls back to English, so a partial translation still works. Product names (Claude, ChatGPT, Codex, GitHub), commands and file names stay as they are.

A language is all of these or none: the tests fail when the interface offers a language the memory can't be written in.

## Develop

You need Node 22.18 or newer: the tests run the TypeScript files directly.

```sh
npm install
npm run check   # type checks (generating worker-configuration.d.ts), every test, the interface build and a dry-run deploy
npm run demo    # the real Worker with sample notes, no account: http://localhost:8790/login
```

The tests cover the server, the MCP protocol, the web API and the setup wizard, all against an in-memory GitHub that also plays the GitHub App. The demo has sample notes, proposals and connections. Each step of the setup wizard can be previewed at `http://localhost:8790/api/demo/setup/<step>` (`github`, `owner-missing`, `gone`, `wrong`, `failed`, `signin`, `repo`, `all`, `public`, `choose`, `profile`, `connect`); `http://localhost:8790/api/demo/app` goes back to the app. Two newer versions are announced, and what Settings shows about them can be previewed at `http://localhost:8790/api/demo/version/<state>`: `current` (up to date), `available` (two releases with notes; "Update" pretends to push and the demo "deploys" it 20 seconds later), `security` (a security fix: the banner and the warning dot), `manual` (a release that needs steps by hand), `updating` (pushed, Cloudflare is publishing it), `slow` (the same after 11 minutes), `enable` (the GitHub App doesn't see the copy of the project yet; "Done, check" links it), `terminal` (the demo's own: a manual setup, `npm run update`) and `failed` (the list of versions can't be read). Everything lives in memory and resets on restart.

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
| `src/index.ts` | OAuth setup and routing: `/mcp` (OAuth, or a cloud agent's token) → `mcp.ts`; `/oauth/*`, `/.well-known/*` → the OAuth library; `/api/setup`, `/setup/*` → `setup.ts`; `/authorize`, `/callback` → `auth.ts` (web sign-ins come back to `/callback` too, told apart by a cookie); `/login`, `/api/*` → `web.ts`; anything else → the interface's files |
| `src/env.ts` | The Worker's bindings and variables, and the connection scopes |
| `src/config.ts` | Where the configuration comes from (guided setup in KV, or manual secrets) and the reuse of GitHub App tokens |
| `src/githubapp.ts` | The GitHub App created from its manifest, RS256 JWT signing, installation tokens |
| `src/setup.ts`, `src/templates.ts` | The guided setup steps and the starter notes, in English and Italian |
| `src/auth.ts`, `src/html.ts`, `src/signin.ts` | The consent page for a new connection, the account check, and the GitHub sign-in shared with the web interface |
| `src/mcp.ts` | The stateless MCP endpoint: a new server per request, JSON responses, no Durable Objects |
| `src/tools.ts` | The 8 tools, the 3 prompts, notes as resources, the rules of use that `memory_context` returns, and file protection |
| `src/web.ts` | The web session and the interface's API (notes, search, history, proposals, connections, settings) |
| `src/proposals.ts` | Reads proposals and files approved rules in the right section, in both languages |
| `src/settings.ts`, `src/usage.ts`, `src/names.ts`, `src/access.ts` | Settings in KV, and each connection's last use and chats (whether they load the memory and save to it), name and access (what it may do, which folders it sees: never more than its consent) |
| `src/tokens.ts` | Tokens for cloud agents: created in Connections, shown once, kept only as their hash with a connection id (so names, access and usage work as for OAuth connections), renewed while used, revoked from Connections |
| `src/store.ts` | Reads the whole memory at the latest commit with one tarball download, caches it in KV per commit, writes through the Contents API with version checks. File dates and authors come from GraphQL (200 files per request), cached per commit |
| `src/tar.ts`, `src/bytes.ts` | The reader for GitHub's tarballs, and byte helpers (UTF-8, base64, git blob ids) |
| `src/search.ts` | Accent- and case-insensitive keyword search, without English and Italian stopwords |
| `src/semantic.ts`, `src/search.wasm` | Search by meaning: notes cut into passages, vectors from Workers AI (bge-m3) in one binary KV value, refreshed a step at a time once the memory has been unchanged for two minutes, searched by sign bits then int8 dot products. The 307-byte WebAssembly module is written byte by byte by `scripts/search-wasm.mjs` (no toolchain; a test checks the committed file): plain JavaScript loops are too slow in a fresh isolate for the free plan's 10 ms of CPU |
| `src/health.ts` | What the Today view reads: each project's status and next steps, the memory's health checks, links between notes, archived notes, imported memories |
| `src/guard.ts` | Checks on paths, sizes and sensitive data |
| `src/i18n.ts` | The server's texts (consent page, errors, commits) |
| `web/` | The interface (React and Vite): translations in `web/src/i18n/`, per-app instructions in `web/src/clients.ts` |
| `plugins/claude-code/`, `.claude-plugin/marketplace.json` | The Claude Code plugin and the marketplace that lists it: hooks that remind Claude to read the memory at the start, keep its rules through compaction and save after a commit (`hooks/loop.mjs`, plain Node, no server of its own). Try a change with `claude --plugin-dir plugins/claude-code` and `claude plugin validate .` |
| `scripts/setup.mjs` | `npm run setup`: Cloudflare sign-in, build, deploy, then the guided setup |
| `scripts/update.mjs`, `scripts/local-changes.mjs` | `npm run update`, for terminal installs: the newest release tag, `npm ci`, deploy (Wrangler's KV id in `wrangler.jsonc` and npm's rewrites of `package-lock.json` are put back first) |
| `scripts/release.mjs`, `scripts/bundle.mjs`, `scripts/changelog.mjs` | `npm run release` (maintainers): the release notes, the update bundle and `docs/version.json` |
| `test/` | Unit and end-to-end tests, against an in-memory GitHub and KV (`helpers.ts`, with a fake embedder for search by meaning); `smoke/` has the demo and the runtime smoke test, with their own `wrangler.jsonc` without Workers AI, so they run without a Cloudflare sign-in |

## Limits

The memory is meant for a few thousand Markdown files (search by meaning is measured up to 2,000 passages, 2 to 4 ms of CPU per search). On the Workers free plan the practical limit is KV writes (1,000 a day), enough for a few hundred saves a day from several assistants; Workers AI's free allowance (10,000 neurons a day) embeds a memory of 60 KB for about 16. KV writes come from:

- the memory cache: one per new commit (including commits made on GitHub), plus one for file dates when the library opens;
- search by meaning: two per step of its index, which runs once the memory has been unchanged for two minutes (a burst of saves costs one step) or while Settings fills it, and none when it is off;
- the GitHub App token: about once an hour at most;
- last use and chats: at most once every 10 minutes per active connection, plus at most two per chat (when it first loads the memory, when it first saves);
- the OAuth library: when an assistant connects and when it renews its token (about hourly while in use);
- tokens for cloud agents: two when one is created, two when one is regenerated, one when one is revoked (plus deletes), and at most one a day per token in use (its 90 days start over);
- the web interface: two per sign-in, one per settings save, a few during setup.

## Releasing

For the maintainer. Every installation reads `docs/version.json` on the website when its owner opens the interface, and one-click updates install the release's bundle into the owner's copy of the project. Terminal installs move to the newest `v<x.y.z>` tag with `npm run update`.

1. **Write the notes** under `## Unreleased` in `CHANGELOG.md`: the same short, plain-text bullets under `### English` and `### Italiano`, one change each (at most 50 per language, 1000 characters each). Right below `## Unreleased`, add `Security: yes` for a security fix (shown prominently, with a notice on the other pages), or `Manual: <English text> | <Italian text>` when the update needs steps by hand.
2. **Preview it:** `npm run release -- 0.2.0 --dry-run` builds the bundle under the system's temp folder and prints the `docs/version.json` entry, without committing anything. It also stops on what installations would refuse: notes too long, a `wrangler.jsonc` whose format one-click updates can't merge, more than 30 changed files that aren't text.
3. **Release it,** on `main` with a clean tree and the GitHub CLI signed in: `npm run release -- 0.2.0`. It commits "Release 0.2.0" and tags `v0.2.0`, builds the bundle from the tag, then asks before pushing, creating the GitHub release and committing "Announce 0.2.0". If a step fails, run the same command again: it picks up where it stopped, and refuses a bundle online that isn't the one built from the tag.
4. **Try it** before people do: run one real one-click update on a Worker on the Free plan and read its CPU time in Workers Logs (observability is on). The bundle is inflated whole on every update; `test/bundle.test.ts` keeps its size under a budget.

Keep in mind:

- **Keep `main` equal to the latest release.** The Deploy button copies whatever `main` is, under the last release's version number: work on branches and merge when you release.
- **Never require a new secret or variable in a release.** One-click updates change files only, and Workers Builds keeps the old secrets and variables: a new setting needs a default that works without it.
- **The manual flag is a last resort.** A `Manual:` release turns one-click updates off for it and for every later version until the owner is past it, so its text must give everyone, Deploy-button copies included, a complete way through: point to "Update by hand" in the README.
- **`docs/version.json` stays at `"schema": 1`.** Old servers refuse any other schema and would never hear of an update again: only add fields (they ignore unknown ones), and if a new format is ever needed, publish it in a second file next to this one.
- **The repository is what every installation trusts.** Whoever can push to `main` or edit a release can ship code to every one-click install: keep two-factor authentication on, protect `main`, turn on immutable releases, and give GitHub Actions no `contents: write`.

The bundle (`one-ai-memory-<version>.tar.gz`) holds every tracked file except `docs/`, `design/` and `.github/`, exactly as git stores them, plus `one-ai-memory-release.json`: each file's blob sha and mode, and the managed files that are gone (from earlier releases and from any commit of `main`, since the Deploy button may have copied one). Updates never write to those three folders in a copy.

## Ground rules

- Dependencies are pinned to exact versions published at least two weeks earlier.
- The interface stays calm: flat surfaces, no gradients, no glass, colors only from `web/src/styles/tokens.css` (they come from the design file in `design/`).
- Nothing an assistant writes may run in the page: Markdown never renders raw HTML, and the CSP in `web/public/_headers` stays strict.
- Never store secrets in the memory or in the repository. PNG files are never committed: README screenshots are WebP in `docs/screenshots/`, and the FigCraft and VectorCraft sources go through Git LFS.

Contributions are released under the project's [MIT License](LICENSE).
