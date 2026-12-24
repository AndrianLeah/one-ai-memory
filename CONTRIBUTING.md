# Contributing

Thanks for helping One AI Memory. The project is small on purpose: a Cloudflare Worker (`src/`) and a React interface (`web/`), with the rules both follow and the tests that hold them to it.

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
3. Register the language: add `{ code: "nl", name: "Nederlands" }` to `LANGUAGES` in `web/src/i18n/translate.ts`, in the list's order. Its files are found and loaded by their names.
4. Give the memory its words: add the language to `MEMORY_LANGS` and `LAYOUTS` in `src/layouts.ts` (folder and file names, the section headings and proposal labels the server reads), and write its starter notes in `src/memory/nl.ts` (copy `en.ts`), using exactly those words.
5. Translate the server's texts (the consent page, errors, commit subjects), all of them: copy `src/messages/en.ts` to `src/messages/nl.ts`, and add it to `MESSAGES` in `src/i18n.ts`.
6. Check it: `npm run typecheck`, `npm test` (`test/i18n.test.ts` checks the keys, the `{placeholders}` and that every part is registered; `test/languages.test.ts` checks that the server reads back a memory in the language), then `npm run demo` and choose the language in Settings.
7. Open a pull request.

A text of the interface you leave out falls back to English, so a partial translation of it still works; the server's texts must be complete. Product names (Claude, ChatGPT, Codex, GitHub), commands and file names stay as they are.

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
| **The Worker** | |
| `src/index.ts` | The entry: OAuth and routing. Each request goes to `mcp.ts`, `auth.ts`, `setup/`, `web/` or the interface's files |
| `src/env.ts`, `src/config.ts` | The bindings and variables, and where the configuration comes from: the guided setup in KV, or manual secrets |
| `src/open-memory.ts` | The memory as one request uses it: repository, settings, layout and search index, each loaded when first asked for |
| `src/kv.ts`, `src/http.ts`, `src/errors.ts` | What is stored, the requests and answers, and the errors with the words the owner or the assistant reads |
| **For assistants** | |
| `src/mcp.ts` | The stateless MCP endpoint: a new server per request, JSON responses, no Durable Objects |
| `src/tools/` | The 8 tools (`read.ts`, `write.ts`, `context.ts`, with their input in `schemas.ts`), the 3 prompts, notes as resources, and the rules of use that `memory_context` returns (`protocol.ts`) |
| `src/auth.ts`, `src/html.ts`, `src/signin.ts` | The consent page for a new connection, and the GitHub sign-in shared with the web interface |
| `src/tokens.ts` | Tokens for cloud agents: shown once, kept only as their hash, renewed while used |
| `src/connections.ts`, `src/names.ts`, `src/access.ts`, `src/usage.ts` | A connection, OAuth or token: its name, what it may do and see (never more than its consent), its last use and chats |
| **For the web interface** | |
| `src/api-types.ts` | Every route of the interface's API and what it answers, for both sides |
| `src/web/`, `src/session.ts` | Those routes, a file for each area, and the owner's session |
| `src/setup/`, `src/githubapp.ts` | The guided setup, a file for each step, and the GitHub App it creates |
| `src/update/`, `src/version.ts` | Which versions are out (`check.ts`, `status.ts`), and the one-click update: the bundle checked, `wrangler.jsonc` merged, one commit in the owner's copy (`run.ts`) |
| **The notes** | |
| `src/store.ts`, `src/github.ts`, `src/tar.ts` | Reads the whole memory at the latest commit with one tarball download, cached in KV per commit; writes one note through the Contents API with version checks, or several in one commit. Dates and authors come from GraphQL (200 files per request) |
| `src/commits.ts` | The commit messages: written here, read back by the activity |
| `src/layouts.ts`, `src/vocabulary.ts` | The memory's own words in each language, and what they mean: which note is a project, which heading holds rules |
| `src/sections.ts`, `src/proposals.ts`, `src/links.ts`, `src/text.ts` | A note's sections, items and links, and the edits that change one line and leave the rest; proposals; text helpers |
| `src/health.ts` | What Today reads: projects, next steps, what needs care, imported memories |
| `src/guard.ts`, `src/protection.ts`, `src/settings.ts` | Checks on paths, sizes and sensitive data; the protected files; the owner's settings |
| `src/search.ts` | Accent- and case-insensitive keyword search |
| `src/semantic/`, `src/search.wasm` | Search by meaning ([how it works](TECHNICAL.md#search-by-meaning)): passages, vectors, the index in KV, its refresh and the search. `scripts/search-wasm.mjs` writes the WebAssembly module byte by byte (no toolchain; a test checks the committed file) |
| `src/templates.ts`, `src/memory/` | The starter notes, a file per language |
| `src/i18n.ts`, `src/messages/` | The server's texts, a file per language |
| `src/release-format.ts` | What a release is made of, for the server that installs it and the scripts that make it |
| **The interface** (`web/`, React and Vite) | |
| `web/src/api/` | The one way to the server: requests typed by `src/api-types.ts`, the cache, `useApi` and `useMutation` |
| `web/src/pages/`, `web/src/components/` | A file for each page, with a folder for its parts when it has them, and what pages share |
| `web/src/memory/` | What the memory's pages decide, with no React: what is being written and its drafts (`writing.ts`), our changes to a note one at a time (`queue.ts`, `saving.ts`), ticks, rules, proposals, Today |
| `web/src/markdown.tsx`, `web/src/note-tree.ts` | How a note is drawn, and what is read from it first |
| `web/src/i18n/` | The translations; `translate.ts` has the languages and plurals with no browser, `index.ts` chooses and loads |
| `web/src/clients.ts` | The apps that can connect, and the instructions for each |
| **The rest** | |
| `plugins/claude-code/`, `.claude-plugin/marketplace.json` | The Claude Code plugin and the marketplace that lists it: hooks that remind Claude to read the memory at the start, keep its rules through compaction and save after a commit (`hooks/loop.mjs`, plain Node, no server of its own). Try a change with `claude --plugin-dir plugins/claude-code` and `claude plugin validate .` |
| `scripts/setup.ts` | `npm run setup`: Cloudflare sign-in, build, deploy, then the guided setup |
| `scripts/update.ts`, `scripts/local-changes.ts`, `scripts/deployed.ts` | `npm run update`, for terminal installs: the newest release tag, `npm ci`, deploy (Wrangler's KV id in `wrangler.jsonc` and npm's rewrites of `package-lock.json` are put back first). It remembers the commit it last deployed, so a deploy that failed is tried again; when it can't know what is online, it says so and asks |
| `scripts/release.ts`, `scripts/bundle.ts`, `scripts/changelog.ts` | `npm run release` (maintainers): the release notes, the update bundle and `docs/version.json` |
| `scripts/check.ts` | `npm run check`: the types, the tests and the build at the same time; `.github/workflows/check.yml` runs it on every pull request and on `main` |
| `scripts/shell.ts`, `scripts/start.mjs` | What the scripts share. Each command starts from a two-line `.mjs` of its own name, which an old Node can read, to say which Node it needs |
| `test/` | Unit and end-to-end tests, against an in-memory GitHub and KV (`helpers.ts`, with a fake embedder for search by meaning); `interface-*.test.ts` test the interface (`interface-page.ts` draws its real components in Node, with no browser); `smoke/` has the demo and the runtime smoke test, with their own `wrangler.jsonc` without Workers AI, so they run without a Cloudflare sign-in |

## Change the code

One rule for all of these: **say each thing once**, in the module that owns it, and let the types carry it to the other side.

- **A route of the interface's API:** declare it in `src/api-types.ts`, with its answer, and add its handler to the file of its area in `src/web/`. The type check fails until both are there, and the interface calls it with the same types.
- **A tool for assistants:** its input in `src/tools/schemas.ts`, its handler in `read.ts` or `write.ts`; `toolbox.ts` has what every tool needs (the notes the connection may name, the answers, the errors). If it changes what assistants should do, say so in `protocol.ts`.
- **A setting:** its field, default and check in `src/settings.ts`, its type in `src/api-types.ts`. It must work for those who never save it.
- **A message to the owner:** a key in `src/messages/it.ts` and in every other language, then `new HttpError(status, key)`. An assistant reads English: `new MemoryError(text)`.
- **A page of the interface:** what it decides goes in a module with no React and no browser, which a test imports (`i18n/translate.ts` and `route.ts`, not `i18n/index.ts` or `router.ts`); it reads with `useApi`, and `useMutation` runs a button that writes.
- **A setup step:** a file in `src/setup/`, and its route in `STEPS` in `index.ts`.

Some mistakes were made in more than one place before they became rules. `test/rules.test.ts` and `test/line-endings.test.ts` look for them:

- **A note may have Windows line endings.** Read its lines with `splitLines` and change them with `editLines` (`src/text.ts`), never `split("\n")`.
- **No word of the memory outside `src/layouts.ts`.** Ask `src/vocabulary.ts` what a path or a heading is: the answer holds in all nine languages.
- **A failed read is not "nothing there".** KV goes through `readStored` and `writeStored` (`src/kv.ts`), which fail with words of their own; only caches that can be rebuilt call it directly.
- **Several notes, one commit.** A change that touches more than one note goes through `store.commitFiles`: it lands whole or not at all.
- **A request or an answer is read once**, never copied with `clone()`: a copy is read whole, past any size limit, and in Node 22.18 it can take the original's body with it.
- **GitHub is called through `src/github.ts`**, and a repository is known by its number: names change.
- **The interface imports from `src/` only modules that run anywhere:** `api-types`, `layouts`, `links`, `release-format`, `sections`, `text` and `vocabulary`.
- **No `any`, no `@ts-ignore`, no two modules that import each other.**
- **In the interface** (`test/interface-rules.test.ts`): only `web/src/api/` calls the server, other sites open with `NewTabLink`, copying goes through `useCopy`, Enter and Escape through `pressed()` (a word may still be being composed), and no component imports a page.
- **Folders are copied with `cp` from `node:fs/promises`**, never `cpSync` (`test/scripts-copy.test.ts`): on Windows it stops Node when a path has an accented letter.

A bug that could happen elsewhere gets the same treatment: fix every case, write the rule here, add its check.

## Limits

The memory is meant for a few thousand Markdown files (search by meaning is measured up to 2,000 passages, 2 to 4 ms of CPU per search). On the Workers free plan the practical limit is KV writes (1,000 a day), enough for a few hundred saves a day from several assistants; Workers AI's free allowance is far more than a personal memory needs. KV writes come from:

- the memory cache: one per new commit (including commits made on GitHub), plus one for file dates when the library opens;
- search by meaning: two per step of its index, which runs once the memory has been unchanged for two minutes (a burst of saves costs one step) or while Settings fills it, and none when it is off;
- the GitHub App token: about once an hour at most;
- last use and chats: at most once every 10 minutes per active connection, plus at most two per chat (when it first loads the memory, when it first saves) and one per 10 minutes in which it loads the memory again;
- the OAuth library: when an assistant connects and when it renews its token (about hourly while in use);
- tokens for cloud agents: two when one is created, two when one is regenerated, one when one is revoked (plus deletes), and at most one a day per token in use (its 90 days start over);
- the web interface: two per sign-in, one a day while it is used (the session's 30 days start over), one per settings save, a few during setup.

## Releasing

For the maintainer. Every installation reads `docs/version.json` on the website when its owner opens the interface, and one-click updates install the release's bundle into the owner's copy of the project. Terminal installs move to the newest `v<x.y.z>` tag with `npm run update`.

1. **Write the notes** under `## Unreleased` in `CHANGELOG.md`: the same short, plain-text bullets under `### English` and `### Italiano`, one change each (at most 50 per language, 1000 characters each). Right below `## Unreleased`, add `Security: yes` for a security fix (shown prominently, with a notice on the other pages), or `Manual: <English text> | <Italian text>` when the update needs steps by hand.
2. **Preview it:** `npm run release -- 0.2.0 --dry-run` builds the bundle under the system's temp folder and prints the `docs/version.json` entry. It changes nothing. It also stops on what installations would refuse: notes too long, a `wrangler.jsonc` whose format one-click updates can't merge, more than 30 changed files that aren't text.
3. **Release it,** on `main` with a clean tree and the GitHub CLI signed in: `npm run release -- 0.2.0`. It makes the commit "Release 0.2.0" (the version in `package.json`, `package-lock.json` and `server.json`, the notes under their heading), builds the bundle from it and asks. Until the yes nothing here changes: `main`, the folder and the tags stay as they are. Then it pushes the commit with its tag `v0.2.0`, creates the GitHub release, pushes "Announce 0.2.0" and moves `main` here to GitHub's. If a step fails, run the same command again: it goes on from what GitHub has, and refuses a bundle online that isn't the one built from the tag.
4. **Try it** before people do: run one real one-click update on a Worker on the Free plan and read its CPU time in Workers Logs (observability is on). The bundle is inflated whole on every update; `test/bundle.test.ts` keeps its size under a budget.

Keep in mind:

- **Keep `main` equal to the latest release.** The Deploy button copies whatever `main` is, under the last release's version number: work on branches and merge when you release.
- **Never require a new secret or variable in a release.** One-click updates change files only, and Workers Builds keeps the old secrets and variables: a new setting needs a default that works without it.
- **The manual flag is a last resort.** A `Manual:` release turns one-click updates off for it and for every later version until the owner is past it, so its text must give everyone, Deploy-button copies included, a complete way through: point to "Update by hand" in the README. `npm run update` shows the steps of every release on the way, and `docs/version.json` never drops a `Manual:` release when it trims old ones.
- **`docs/version.json` stays at `"schema": 1`.** Old servers refuse any other schema and would never hear of an update again: only add fields (they ignore unknown ones), and if a new format is ever needed, publish it in a second file next to this one.
- **The repository is what every installation trusts.** Whoever can push to `main` or edit a release can ship code to every one-click install: keep two-factor authentication on, protect `main`, turn on immutable releases, and give GitHub Actions no `contents: write`.

The bundle (`one-ai-memory-<version>.tar.gz`) holds every tracked file except `docs/`, `design/` and `.github/`, exactly as git stores them, plus `one-ai-memory-release.json`: each file's blob sha and mode, and the managed files that are gone (from earlier releases and from any commit of `main`, since the Deploy button may have copied one). Updates never write to those three folders in a copy.

## Ground rules

- Dependencies are pinned to exact versions published at least two weeks earlier.
- The interface stays calm: flat surfaces, no gradients, no glass, colors only from `web/src/styles/tokens.css` (they come from the design file in `design/`).
- Nothing an assistant writes may run in the page: Markdown never renders raw HTML, and the CSP in `web/public/_headers` stays strict.
- Never store secrets in the memory or in the repository. PNG files are never committed, except the icons in `design/icons/`: README screenshots are WebP in `docs/screenshots/`, and the FigCraft and VectorCraft sources go through Git LFS.

Contributions are released under the project's [MIT License](LICENSE).
