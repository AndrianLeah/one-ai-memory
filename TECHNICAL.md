# One AI Memory: technical details

How it works inside, for those who want to know. The [README](README.md) covers what it's for and how to use it; [CONTRIBUTING](CONTRIBUTING.md) covers the code's layout, tests and releases.

- [How it fits together](#how-it-fits-together)
- [How the memory works](#how-the-memory-works)
- [Search by meaning](#search-by-meaning)
- [Security](#security)
- [Install from a terminal](#install-from-a-terminal)
- [Manual installation](#manual-installation)
- [Updates, in detail](#updates-in-detail)
- [Update with git](#update-with-git)
- [Start over](#start-over)
- [Development](#development)

## How it fits together

- **A Cloudflare Worker on your account** serves three things: the MCP endpoint assistants connect to (`https://<your-worker>/mcp`, stateless Streamable HTTP with OAuth through Cloudflare's `workers-oauth-provider`), the web interface (React, served as static assets), and the guided setup.
- **The notes** are Markdown files in a private GitHub repository. The Worker reads and writes them through a private GitHub App that the guided setup creates for you.
- **Cloudflare KV** (one namespace) holds the connections (tokens stored only as hashes), the app's key, your settings, a cache of the memory for each commit, and the index of search by meaning.
- **Workers AI** turns notes into vectors for search by meaning, in the same account.

## How the memory works

- **`context.md`** holds who you are and the global rules. Every assistant loads it first, with `memory_context`.
- **Project files** (`projects/<name>.md`) each have a "Project rules" section, read by whoever works on that project. Each rule can say when it applies and why, so it isn't applied where it doesn't belong.
- **Protected files** can't be changed by assistants. At first only `context.md` is protected; you choose the rest in Settings. Assistants propose changes to them in `proposals.md` (`proposte.md` in an Italian memory: every special file and folder is named in the memory's language), and you approve them in the web interface.
- **Eight tools**: `memory_context`, `memory_search`, `memory_read`, `memory_history`, `memory_write`, `memory_edit`, `memory_append`, `memory_delete`. The write tools appear only for connections allowed to write; a connection that proposes changes gets `memory_append`, for the proposals file only. Connections limited to some folders see and change only those, plus `context.md` and the proposals file.
- **No lost work.** Replacing a file needs the version the assistant read, so one assistant can't overwrite another's changes. Every change is a commit that names the connection that made it.
- **The same for every client.** The rules of use come back in `memory_context`'s result, which every client passes to its model, and the server enforces the limits (protected files, versions, sensitive data, paths, rules of at most 600 characters, and the size per note when you set it to refuse) whatever the model does.
- **Kept tidy, with your OK.** Connections that can write also get a "Needs care" list in `memory_context`: the same health checks as Today. Assistants offer to fix them when a task ends, never on their own, and archive finished notes rather than delete them; the `tidy_memory` prompt starts from that list.

## Search by meaning

- Each note is cut into passages: its introduction and each section (lessons and journal entries one by one), long ones in groups of paragraphs and list items. Workers AI's `bge-m3` model turns each passage into a vector of 1,024 numbers; it works across languages alike.
- The vectors live in the Worker's KV as one value: int8 numbers, their sign bits, and a small header. Passages are keyed by a hash of their text, so an edit embeds again only what it changed. Once the memory has been unchanged for two minutes, the index catches up a step at a time, after the response: a burst of saves costs one step instead of one per save.
- A search compares the query's sign bits with every passage, then scores the nearest exactly, in a 307-byte WebAssembly module (`src/search.wasm`, written by `scripts/search-wasm.mjs`): plain JavaScript was too slow for the free plan's 10 ms of CPU on a freshly started Worker. Results combine similarity with a small boost for matching words.
- It's on by default. Turning it off in Settings deletes the vectors, and search works by keyword alone; it does the same when Workers AI is unavailable or the day's free allowance is used up. Indexing a memory of about 60 KB costs about 20 of the 10,000 free neurons a day.

## Security

- **One user.** Only the GitHub account named at deploy time can set up, sign in or connect assistants. It's checked by numeric ID, so renaming the account changes nothing.
- **Minimal access to GitHub.** A private GitHub App installed on the memory repository only (and, for one-click updates, your copy of the project), using one-hour tokens that can read and write one repository's files and nothing else. Public repositories are refused as the memory, and your copy of the project is never used as one. The app's key and a cache of your notes live in your Cloudflare KV, so keep that account safe.
- **Standard OAuth.** Cloudflare's official library, with PKCE; tokens are stored only as hashes. Connections expire after 90 days without use, web sessions after 30 without use.
- **Tokens for cloud agents, one per connection.** See below: shown once, stored only as hashes, with the same access, folders and history as any connection.
- **Sensitive data refused.** Passwords, API keys, tokens, private keys, card numbers, IBANs and Italian tax codes are blocked, using checksums to avoid false alarms. You can allow a single write on purpose, and the commit records it. Free-form personal data (health, details about others) can't be detected, so the rules forbid it instead, and the filter doesn't clean what is already in the git history.
- **Search by meaning stays in your account.** With it on, the text of your notes goes to Workers AI, in your own Cloudflare account, to be turned into vectors; nothing goes to a third party.
- **A locked-down interface.** A strict session cookie, and notes never run code: no raw HTML, a strict Content Security Policy.
- **Checked paths, few dependencies.** Only `.md` files up to 200 KB, no hidden folders. Every dependency is pinned to an exact version.

## Tokens for cloud agents

Agents that run without a browser (Codex cloud, Antigravity's remote agents, Copilot's cloud agent) can't sign in with OAuth. The owner creates a token for each one in that agent's guide in Assistants → Connect an assistant, which then shows the token in the step that hands it to the agent:

- **The token** is `oam_` followed by 32 random bytes in base64url. It's shown once; KV keeps only its SHA-256, with the connection's id, its name and the owner who created it (`src/tokens.ts`). The sensitive-data check recognises the `oam_` shape, so a token isn't saved into the memory by mistake.
- **A connection like the others.** Its name, access (write, propose or read), folders and usage are kept under its connection id, exactly as for an OAuth connection, so its page in Assistants works the same: renaming, access, preview and disconnecting. By default it reads and saves directly, like an OAuth connection approved with writing.
- **On `/mcp`**, a request whose `Authorization` is `Bearer oam_…` takes the token path before the OAuth provider, whatever its method; anything else goes to OAuth as before. An unknown, revoked or expired token gets a 401 whose message tells the agent to ask for a new one, with no `WWW-Authenticate` header, so no app starts an OAuth flow.
- **Lifetime.** A token lasts while it's used at least once every 90 days, like an OAuth connection: its KV record expires after 90 days, renewed at most once a day while in use. Revoking deletes it; KV may keep answering for up to a minute at other locations. At most 20 tokens at once.
- **Regenerate.** An agent that lost its token gets a new one for the same connection (the card's … menu → Regenerate the token): the old token stops working like a revoked one, and the name, access, folders and history stay, since they're kept by the connection id. The new token is shown once, like the first.
- **What the agent can do with it.** Anyone who reads the token can use it until it's revoked, the agent and what it runs included. Give each token only the access its work needs.
- **How each agent gets it.** Codex cloud: an HTTP secret in the environment (Key `ONE_AI_MEMORY_TOKEN`, the server's host under Allowed domains). Antigravity's remote agents: a Bearer network secret for the server's host, which adds the header itself. Copilot's cloud agent: the repository secret `COPILOT_MCP_ONE_AI_MEMORY_TOKEN`, used by an `http` MCP server in the repository's Copilot settings. Any other agent: a network secret if the app has one, else the variable `ONE_AI_MEMORY_TOKEN`.

The AGENTS.md block, committed at the root of the repository the agent works on, tells the agent to call the memory with one `curl` per tool call when its tools aren't loaded in the session, and to carry on without it if the call fails; stateless MCP needs no handshake, as long as `Accept` lists both types. For Antigravity the block leaves out the `Authorization` line, since its network secret adds it:

```sh
curl -sS https://<your-worker>.workers.dev/mcp \
  -H "Authorization: Bearer $ONE_AI_MEMORY_TOKEN" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  --data-binary @- <<'JSON'
{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"memory_context","arguments":{}}}
JSON
```

Apps that can load a remote MCP server with a custom header can use the token there instead: `Authorization: Bearer <token>`.

## Install from a terminal

Clone the repository and run `npm install`, then `npm run setup` (Node 22.18 or newer). It asks for your GitHub username, signs you in to Cloudflare, deploys, and opens the guided setup.

## Manual installation

Without the guided setup: use your own OAuth App and fine-grained token instead of the GitHub App. When `GITHUB_TOKEN`, `MEMORY_REPO` and `ALLOWED_GITHUB_USER_ID` are set, the guided setup no longer appears.

1. Create a GitHub OAuth App with the callback URL `https://<your-worker>/callback`.
2. Create a fine-grained token for the memory repository only, with *Contents* set to read and write.
3. Make sure the repository has at least one commit, for example a `context.md` (the starter files are in [`src/memory/`](src/memory), one file per language).
4. Save each value with `npx wrangler secret put <NAME>`:

| Secret | Value |
|---|---|
| `GITHUB_TOKEN` | The fine-grained token |
| `MEMORY_REPO` | `your-username/ai-memory` |
| `ALLOWED_GITHUB_USER_ID` | Your numeric ID (the `id` at `https://api.github.com/users/<your-username>`) |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | The OAuth App's client ID and a client secret |
| `PUBLIC_URL` *(optional)* | A fixed public address for the server |
| `MEMORY_BRANCH` *(optional)* | The branch, if it isn't `main` |
| `PROTECTED_PATHS` *(optional)* | Comma-separated protected paths (default: `context.md`) |

**Save them all as secrets, not as dashboard variables**, even the ones that aren't secret: every deploy replaces dashboard variables with those in `wrangler.jsonc`, and the Worker silently falls back to the guided setup. If you already set them as variables, delete them in the dashboard (Worker → Settings → Variables and secrets) and save them again with `wrangler secret put`.

## Updates, in detail

- **One-click updates** (copies made with the Deploy button): **Update** commits the new version's files into your copy of the project on GitHub, and Workers Builds deploys them. Files you changed in your copy are replaced (GitHub keeps the old versions); `wrangler.jsonc` keeps your Worker's name, its owner, its routes and the variables you added. Each release is checked against the sha256 that the project's website announces.
- **Terminal installs**: `npm run update` moves to the newest release tag, installs the exact dependencies and deploys again.

## Update with git

For a version marked *steps by hand* or too large for one click, in a clone of your copy (replace `0.2.0` with the version):

```sh
git fetch https://github.com/AndrianLeah/one-ai-memory.git tag v0.2.0
git checkout v0.2.0 -- . ":(exclude)wrangler.jsonc" ":(exclude)docs" ":(exclude)design" ":(exclude).github"
git commit -m "Update One AI Memory to 0.2.0" && git push
```

Cloudflare publishes the commit in a few minutes. Files an update removed may stay in your copy: they do no harm, and the next one-click update deletes them. The [README](README.md#update-by-hand) has the same update from the browser, without git.

**Coming from 0.1.0:** 0.1.0 has no Update button, so update by hand once: the browser or git steps for a Deploy-button copy, or `git pull` then `npm run update` for a terminal install (answer yes when it offers to deploy). From 0.2.0 on, Settings tells you when and how to update.

## Start over

Delete the app on GitHub (Settings → Developer settings → GitHub Apps → the app → Advanced), then open the Worker's address. The guided setup starts again, and your notes stay in the repository. To reset by hand instead, from a clone of your copy: `npx wrangler kv key delete install:v1 --binding OAUTH_KV --remote`.

## Development

```sh
npm install
npm run check   # type checks, every test, the builds and a dry-run deploy
npm run demo    # the real Worker with sample notes, no account: http://localhost:8790/login
```

The code's layout, local setup and limits are in [CONTRIBUTING.md](CONTRIBUTING.md).
