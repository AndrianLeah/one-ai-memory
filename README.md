<p align="center">
  <a href="design/icons/"><img src="design/icons/linux/hicolor/scalable/apps/one-ai-memory.svg" width="168" alt="One AI Memory: an engraved squirrel on periwinkle"></a>
</p>

# One AI Memory

One shared memory for all your AI assistants: a remote MCP server on your own Cloudflare Workers account, keeping Markdown notes in your private GitHub repository.

By [Andrian Leah](https://github.com/AndrianLeah). The original project is [github.com/AndrianLeah/one-ai-memory](https://github.com/AndrianLeah/one-ai-memory): if it helps you, [give it a star](https://github.com/AndrianLeah/one-ai-memory) so others can find it.

**[Website](https://andrianleah.github.io/one-ai-memory/)** · [Install](#install) · [Updates](#updates) · [Connect your assistants](#connect-your-assistants) · [The web interface](#the-web-interface)

![The Memory page in the light theme: the note library, a project note opening on its status and next steps, and who wrote it](docs/screenshots/memory.webp)

## What it does

- **One memory for every assistant.** Claude (even several accounts), ChatGPT, Codex, Claude Code, Cursor, VS Code, Gemini and more read and write the same notes.
- **Your notes, your repository.** Plain Markdown in a private GitHub repo. Edit it by hand or open it in Obsidian. Every change is a commit that names the assistant that made it.
- **Rules you control.** Global rules and per-project rules. Assistants propose new ones, changes and removals; you approve them.
- **A web interface** to read, search, edit and govern the memory, on desktop or phone.
- **Sensitive data blocked.** Passwords, keys, card numbers and the like.
- **Free.** Made for personal use: a few thousand notes fit easily in Cloudflare's free plan.

## Install

You need a **GitHub account** and a **Cloudflare account** (free plan). Nothing to install on your computer, no tokens to copy.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/AndrianLeah/one-ai-memory)

The button opens Cloudflare's form. You only do three things there:

1. At the top, under **Git account**, press **New GitHub connection** and allow Cloudflare on GitHub. This is needed only the first time: afterwards your GitHub account is already selected.
2. Type your GitHub username in **OWNER_GITHUB_LOGIN**. Only that account can set up and open the memory.
3. Press **Deploy**.

Everything else is already filled in: leave it as it is. *Create private Git repository* is up to you; it works either way.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/deploy-guide-dark.webp">
  <img src="docs/screenshots/deploy-guide.webp" width="640" alt="A drawing of Cloudflare's form: 1, Git account, New GitHub connection; 2, the OWNER_GITHUB_LOGIN field for your GitHub username; 3, the Deploy button. Everything else is already filled in.">
</picture>

The same guide, with what happens next, is on the [install page](https://andrianleah.github.io/one-ai-memory/install.html).

Cloudflare then copies the project to your GitHub and deploys the Worker, which takes a couple of minutes.

Then open the Worker's address (it ends in `.workers.dev`) and follow the four guided steps:

1. **Connect GitHub**: one click creates a private GitHub App, just for you.
2. **Create the memory**: a private repository for your notes.
3. **Introduce yourself**: your name, your language, and the rules every assistant should follow.
4. **Connect your assistants**: the quickest way to connect each app you use.

![The setup wizard at step 2, "Create the memory"](docs/screenshots/setup.webp)

Prefer the terminal? Clone the repository and run `npm install`, then `npm run setup` (Node 22.18 or newer). It asks for your GitHub username, signs you in to Cloudflare, deploys, and opens the guided setup.

<details>
<summary>Manual install, without the guided setup</summary>

Use your own OAuth App and fine-grained token instead of the GitHub App. When `GITHUB_TOKEN`, `MEMORY_REPO` and `ALLOWED_GITHUB_USER_ID` are set, the guided setup no longer appears.

1. Create a GitHub OAuth App with the callback URL `https://<your-worker>/callback`.
2. Create a fine-grained token for the memory repository only, with *Contents* set to read and write.
3. Make sure the repository has at least one commit, for example a `context.md` (the starter files are in [`src/templates.ts`](src/templates.ts)).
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

</details>

## Updates

When you open the interface, **Settings → Version** shows the version you run, what's new in each newer one, and how to update. A dot on Settings means a new version is out; a security fix also shows a notice on the other pages. To get an email as well, open this repository on GitHub and choose **Watch → Custom → Releases**.

Updating keeps your memory, the connected assistants and your settings as they are.

- **Installed with the Deploy button:** once, turn on one-click updates. On GitHub, open the memory's app (Settings → Applications → Installed GitHub Apps → Configure), add your copy of the project under *Repository access* (usually called `one-ai-memory`, like your Worker), and save; Settings → Version shows the same steps. Then each new version is one click: **Update** puts it into your copy on GitHub, and Cloudflare publishes it in 1 to 3 minutes. Files you changed in your copy are replaced (GitHub keeps the old versions); `wrangler.jsonc` keeps your Worker's name and owner.
- **Installed from a terminal:** run `npm run update` in the project folder. It moves to the newest release, installs the exact dependencies and deploys again.

### Update by hand

For a version marked *steps by hand*, an update too large for one click, or coming from 0.1.0: get the new files as below, then do any steps the release notes give. A terminal install runs `npm run update`. For a copy made by the Deploy button:

- **In the browser:** on the [releases page](https://github.com/AndrianLeah/one-ai-memory/releases), download `one-ai-memory-<version>.tar.gz` and extract it. In your copy on GitHub, choose **Add file → Upload files**, drag in everything you extracted except `one-ai-memory-release.json` and `wrangler.jsonc`, and commit to the main branch. If the release notes say `wrangler.jsonc` changed, make the same change in yours by hand.
- **With git**, in a clone of your copy (replace `0.2.0` with the version):

  ```sh
  git fetch https://github.com/AndrianLeah/one-ai-memory.git tag v0.2.0
  git checkout v0.2.0 -- . ":(exclude)wrangler.jsonc" ":(exclude)docs" ":(exclude)design" ":(exclude).github"
  git commit -m "Update One AI Memory to 0.2.0" && git push
  ```

Cloudflare publishes the commit in a few minutes. Files an update removed may stay in your copy: they do no harm, and the next one-click update deletes them.

### Coming from 0.1.0

0.1.0 has no Update button, so update by hand once: the browser or git steps above for a Deploy-button copy, or `git pull` then `npm run update` for a terminal install (answer yes when it offers to deploy). From 0.2.0 on, Settings tells you when and how to update.

## Connect your assistants

In the interface, **Connections → Connect an assistant** shows the quickest way to connect each app, plus an optional line for its preferences so the assistant loads the memory at the start of every chat. The first time, a consent page asks you to name the connection (for example "Claude work"), choose whether it can write, and sign in with GitHub.

- **Claude** (web, desktop, phone): once per account; Claude Code on the same account picks it up.
- **ChatGPT**: on the web only. Read and write on Business, Enterprise and Edu; read only on Pro.
- **Also** Claude Code, Codex, Cursor, VS Code and Copilot CLI, Gemini CLI, Antigravity, LM Studio, Grok Build, and any app with remote MCP and OAuth (Zed, Warp, Raycast, Devin…) at `https://<your-worker>/mcp`.

Apps that show MCP prompts as commands (Claude among them) offer three to connections that can write: **Wrap up the session** saves the project's status, next steps, decisions and lessons; **Start a project** creates its note from the template; **Tidy the memory** merges duplicates and removes what is no longer true, asking before deleting. Apps that support MCP resources can attach any note to a conversation.

![Connect an assistant, with the instructions for one app open](docs/screenshots/connect.webp)

## The web interface

Open the Worker's address in any browser, phone included, and sign in with GitHub. Your changes are commits under your GitHub name, and you can edit protected files too: the protection is for the assistants. Light and dark themes.

- **Memory**: opens on Today: what waits for you, each project's status and next steps, and the memory's health (how much of it every chat loads, and what to tidy). Browse, read, edit, create, rename, move, archive and delete notes; rules show as cards you can edit one by one, next steps can be ticked on the page, each note lists the notes that mention it, and lessons read as a list; <kbd>Ctrl</kbd> <kbd>K</kbd> searches everything.
- **Proposals**: approve, reword or discard what the assistants propose in `proposals.md`: a new rule (in the group you choose), a change or a removal. A reason for discarding reaches every assistant. **Import** turns the memories of another assistant (ChatGPT's list, for example) into proposals.
- **Activity**: every change, by you and your assistants, with what it changed line by line; undo one, or restore a note as it was from its history.
- **Connections**: each connected assistant, its permissions, last use and two weeks of activity. Choose what each one may do (write, propose changes for your approval, or only read) and which folders it sees, look at what it receives at the start of a chat, rename it or revoke it.
- **Settings**: protected files, the sensitive-data check, theme and language, search by meaning, and the version (with one-click updates).

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/today.webp" width="100%" alt="Today: proposals waiting for you, each project's status and open next steps, the latest changes and the memory's health">
      <br><sub><b>Today</b>: what waits for you, where each project stands</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/proposals.webp" width="100%" alt="The Proposals page: an assistant proposes to change a global rule, the current line struck through above the new one">
      <br><sub><b>Proposals</b>: a change to a rule, waiting for your review</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/activity.webp" width="100%" alt="The Activity page with one change open: the line it changed in a project note, and the button to undo it">
      <br><sub><b>Activity</b>: what each change did, and undo</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/access.webp" width="100%" alt="The Connections page with a connection's access open: propose changes only, and see only the projects folder">
      <br><sub><b>Access</b>: what a connection may do, and which notes it sees</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/settings.webp" width="100%" alt="The Settings page with protected files, the sensitive-data check, theme, language and where the memory lives">
      <br><sub><b>Settings</b>: protected files, sensitive-data check, theme</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/memory-dark.webp" width="100%" alt="The Memory page in the dark theme, with a project note open">
      <br><sub><b>Dark theme</b>: a project note</sub>
    </td>
  </tr>
</table>

## How the memory works

- **`context.md`** holds who you are and the global rules. Every assistant loads it first, with `memory_context`.
- **Project files** (`projects/<name>.md`) each have a "Project rules" section, read by whoever works on that project. Each rule can say when it applies and why, so it isn't applied where it doesn't belong.
- **Protected files** can't be changed by assistants. At first only `context.md` is protected; you choose the rest in Settings.
- **Eight tools**: `memory_context`, `memory_search`, `memory_read`, `memory_history`, `memory_write`, `memory_edit`, `memory_append`, `memory_delete`. The write tools appear only for connections allowed to write; a connection that proposes changes gets `memory_append`, for the proposals file only.
- **Search by meaning.** `memory_search` and Ctrl K also find notes written with other words or in another language, next to the usual search by keyword. Each section of a note becomes a vector (Workers AI's bge-m3 model), kept in the Worker's KV; it costs nothing within Workers AI's daily free allowance. On by default; turning it off in Settings deletes the vectors.
- **No lost work.** Replacing a file needs the version the assistant read, so one assistant can't overwrite another's changes.
- **The same for every client.** The rules of use come back in `memory_context`'s result, which every client passes to its model, and the server enforces the limits (protected files, versions, sensitive data, paths) whatever the model does.

## Security

- **One user.** Only the GitHub account named at deploy time can set up, sign in or connect assistants. It's checked by numeric ID, so renaming the account changes nothing.
- **Minimal access to GitHub.** A private GitHub App installed on the memory repository only (and, for one-click updates, your copy of the project), using one-hour tokens that can read and write one repository's files and nothing else. Public repositories are refused as the memory, and your copy of the project is never used as one. The app's key and a cache of your notes live in your Cloudflare KV, so keep that account safe.
- **Standard OAuth.** Cloudflare's official library, with PKCE; tokens are stored only as hashes.
- **Sensitive data refused.** Passwords, API keys, tokens, private keys, card numbers, IBANs and Italian tax codes are blocked, using checksums to avoid false alarms. You can allow a single write on purpose, and the commit records it. Free-form personal data (health, details about others) can't be detected, so the rules forbid it instead, and the filter doesn't clean what is already in the git history.
- **Search by meaning stays in your account.** With it on, the text of your notes goes to Workers AI, in your own Cloudflare account, to be turned into vectors; nothing goes to a third party. Turn it off in Settings and search works by keyword only.
- **A locked-down interface.** A strict session cookie, and notes never run code: no raw HTML, a strict Content Security Policy.
- **Checked paths, few dependencies.** Only `.md` files up to 200 KB, no hidden folders. Every dependency is pinned to an exact version.

## Revoke access and start over

- **One connection:** press *Revoke* on the Connections page. Unused connections expire after 90 days, web sessions after 30.
- **Everything, right now:** on GitHub, suspend or uninstall the memory's app (Settings → Applications → Installed GitHub Apps).
- **Start over:** delete the app on GitHub (Settings → Developer settings → GitHub Apps → the app → Advanced), then open the Worker's address. The guided setup starts again, and your notes stay in the repository. To reset by hand instead, from a clone of your copy: `npx wrangler kv key delete install:v1 --binding OAUTH_KV --remote`.

## Languages

English and Italian, interface and starter notes (an Italian memory uses `progetti/` and `proposte.md`); to add one, see [CONTRIBUTING](CONTRIBUTING.md#add-a-language).

## Development

```sh
npm install
npm run check   # type checks, every test, the builds and a dry-run deploy
npm run demo    # the real Worker with sample notes, no account: http://localhost:8790/login
```

Project layout, local setup and limits are in [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © Andrian Leah. Copies must keep the copyright notice and the license.
