<p align="center">
  <a href="design/icons/"><img src="design/icons/linux/hicolor/scalable/apps/one-ai-memory.svg" width="168" alt="One AI Memory: an engraved squirrel on periwinkle"></a>
</p>

# One AI Memory

**Tell one AI. They all remember.** Claude, ChatGPT, Codex, Cursor and the others share one memory: your preferences, your rules, where each project stands, what you learned along the way. Open a new chat in any app, and it already knows. The notes are yours, kept privately in your GitHub account.

By [Andrian Leah](https://github.com/AndrianLeah). The original project is [github.com/AndrianLeah/one-ai-memory](https://github.com/AndrianLeah/one-ai-memory): if it helps you, [give it a star](https://github.com/AndrianLeah/one-ai-memory) so others can find it.

**[Website](https://andrianleah.github.io/one-ai-memory/)** · [Is it for you?](#is-it-for-you) · [Why it's useful](#why-its-useful) · [Install](#install) · [Connect your assistants](#connect-your-assistants) · [The web interface](#the-web-interface) · [Technical details](TECHNICAL.md)

> **You, in a new chat a week later:** Let's pick up the website.
>
> **ChatGPT without One AI Memory:** Sure! Tell me about it first: which framework does it use, where is it hosted, and what's left to do?
>
> **ChatGPT with One AI Memory:** Picking up from Tuesday in Claude: the contact form is next. As your rules say, I'll use pnpm and deploy only from main.

![The Memory page in the light theme: the note library, a project note opening on its status and next steps, and who wrote it](docs/screenshots/memory.webp)

## Is it for you?

Yes, if you use more than one AI assistant and you're tired of repeating yourself. For example:

- **You write, study or plan with AI.** Your style, your sources and the work in progress come with you to ChatGPT, Claude or Gemini, without pasting them again.
- **You juggle clients and projects.** Each one keeps its rules and where it stands, ready in any chat. No more explaining the brief from the start.
- **You code with more than one assistant.** Claude Code, Cursor, Codex: your conventions and each project's next steps follow you from one to the next.
- **You use AI on your phone and at your desk.** ChatGPT on the go, Claude at your desk: both know the same things about you.

**Probably not for you if** you need a memory shared by a team, a memory service for agents you're building, or a tool that records every chat by itself. Here your assistants save what matters, following the rules you give them.

## Why it's useful

Each assistant keeps its own memory, if it has one. What you tell Claude, ChatGPT doesn't know; a new chat in Cursor starts from zero; you repeat the same things, and your rules drift apart from one app to the next. And what they remember is hard to see, fix or take with you.

One AI Memory gives them a single memory that belongs to you:

- **Say it once, everywhere.** Every assistant you connect reads the same notes and saves what matters as you work, so you pick up where you left off, in any app: on the web, on the desktop or on your phone.
- **They find things the way you ask.** Search works by meaning too: ask with other words, or in another language, and the right note still comes up.
- **You stay in charge.** The rules for all your assistants, and for each project, are yours: assistants propose changes and you approve them. For each assistant you decide whether it can write, only propose, or only read, and which notes it sees. Every change says who made it, and you can undo it.
- **Your notes, as plain files.** Everything is saved as readable text in a private repository on your GitHub: open it, edit it by hand or in Obsidian, take it anywhere.
- **Nothing to run, nothing to pay.** It installs from your browser in a few minutes, runs on a free Cloudflare account of your own, and stays free for personal use.
- **Careful with what it keeps.** Passwords, keys, card numbers and similar data are refused before they are saved.

## Install

You need a **GitHub account** and a **Cloudflare account** (the free plan is enough). Nothing to install on your computer, no codes to copy.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/AndrianLeah/one-ai-memory)

The button opens Cloudflare's form. You only do three things there:

1. At the top, under **Git account**, choose your GitHub account. The first time it isn't there yet: press **New GitHub connection** and allow Cloudflare on GitHub. Cloudflare then opens a page that asks you to select a repository: don't pick one; press the Deploy button above again and choose your account.
2. Type your GitHub username in **OWNER_GITHUB_LOGIN**. Only that account can set up and open the memory.
3. Press **Deploy**.

Everything else is already filled in: leave it as it is. *Create private Git repository* is up to you; it works either way.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/deploy-guide-dark.webp">
  <img src="docs/screenshots/deploy-guide.webp" width="640" alt="A drawing of Cloudflare's form: 1, Git account, New GitHub connection; 2, the OWNER_GITHUB_LOGIN field for your GitHub username; 3, the Deploy button. Everything else is already filled in.">
</picture>

The same guide, with what happens next, is on the [install page](https://andrianleah.github.io/one-ai-memory/install.html).

Cloudflare then copies the project to your GitHub and starts your server, which takes a couple of minutes. Open its address (it ends in `.workers.dev`) and follow the four guided steps:

1. **Connect GitHub**: one click creates a private GitHub App, just for you.
2. **Create the memory**: a private repository for your notes.
3. **Introduce yourself**: your name, your language, and the rules every assistant should follow.
4. **Connect your assistants**: the quickest way to connect each app you use.

![The setup wizard at step 2, "Create the memory"](docs/screenshots/setup.webp)

Prefer the terminal, or a setup without the guided steps? See [Technical details](TECHNICAL.md#install-from-a-terminal).

## Connect your assistants

In the web interface, **Assistants → Connect an assistant** lists the assistants (Claude, ChatGPT, Gemini, GitHub Copilot, other apps), each with the places where you use it. Each guide is a few steps and tells you when the connection works. Then a message to paste into a new chat, also at the end of the page, makes the assistant load the memory, keep it on for every chat (it adds a line to its own instructions, or tells you where to paste it) and say what it knows about you. The first time, a page asks you to name the connection (for example "Claude work"), choose whether it can write, and sign in with GitHub.

- **Claude** (web, desktop, phone): once per account; Claude Code on the same account picks it up.
- **ChatGPT**: on the web only. Read and write on Business, Enterprise and Edu; read only on Pro.
- **Also** Claude Code, Codex, Cursor, VS Code and Copilot CLI, Gemini CLI, Antigravity, LM Studio, Grok Build, and any other app that can connect to MCP servers on the web (Zed, Warp, Raycast, Devin…), at your server's address followed by `/mcp`.

**Claude Code** also has a plugin: it reads the memory at the start of every session and, after a commit, stops once to save what it learned, with no line to add to your settings. The Claude Code guide in Assistants gives the two commands to install it.

**Cloud agents** that work without a browser, such as Codex cloud, Antigravity's remote agents and Copilot's cloud agent, connect with a token instead. Each has its own guide in Connect an assistant: create the token there, give it to the agent in the way that app asks for (an environment secret, a network secret, a repository secret), then add the block the guide gives you to AGENTS.md at the root of the repository the agent works on, and commit and push it. Claude Code on the web needs no token: it uses your Claude connection. Each token is a connection like the others: you choose what it may do and which folders it sees, see when it was last used, and can disconnect it. If an agent loses its token, Regenerate gives the same connection a new one.

In apps that offer ready-made commands (Claude among them), assistants that can write get three: **Wrap up the session** saves where the project stands, the next steps, the decisions and the lessons; **Start a project** creates its note; **Tidy the memory** merges duplicates and removes what is no longer true, asking before deleting anything. Apps that let you attach files to a chat can attach any note.

![Connect an assistant, with the instructions for one app open](docs/screenshots/connect.webp)

## The web interface

Open your server's address in any browser, phone included, and sign in with GitHub. You can change everything, the protected rules too: the protection is for the assistants. Light and dark themes.

- **Memory**: opens on Today: what waits for you, where each project stands and its next steps, and the memory's health (how much of it every chat loads, and what to tidy). Browse, read, edit, create, rename, move, archive and delete notes; rules show as cards you can edit one by one, next steps can be ticked on the page, each note lists the notes that mention it, and lessons read as a list; <kbd>Ctrl</kbd> <kbd>K</kbd> searches everything.
- **Proposals**: approve, reword or discard what the assistants propose: a new rule (in the group you choose), a change or a removal. A reason for discarding reaches every assistant. **Import** turns the memories of another assistant (ChatGPT's list, for example) into proposals.
- **Activity**: every change, by you and your assistants, with the note before and after it; undo one, or bring a note back as it was.
- **Assistants**: each connected assistant, how it is doing and when it was last used. Its own page shows two weeks of activity, with how many of its chats read your rules and saved something. There you choose what each one may do (write, propose changes for your approval, or only read) and which folders it sees, look at what it receives at the start of a chat, rename it or disconnect it.
- **Settings**: protected files, the sensitive-data check, the size per note (a warning, or assistants' writes refused past it), search by meaning, theme and language, and the version (with one-click updates).

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/today.webp" width="100%" alt="Today: the proposals waiting for you, each project's status and open next steps, and the latest changes">
      <br><sub><b>Today</b>: what waits for you, where each project stands</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/proposals.webp" width="100%" alt="The Proposals page: an assistant proposes to change a global rule, the rule as it is now beside what it would become">
      <br><sub><b>Proposals</b>: a change to a rule, waiting for your review</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/activity.webp" width="100%" alt="The Activity page with one change open: the project note before and after it, side by side, and the button to undo it">
      <br><sub><b>Activity</b>: what each change did, and undo</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/access.webp" width="100%" alt="An assistant's page: it asks before writing, sees only the projects folder, and how its last chats went">
      <br><sub><b>An assistant</b>: what it may do, and which notes it sees</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/settings.webp" width="100%" alt="The Settings page: the one thing to do first, then the look and the privacy settings, each with its drawing">
      <br><sub><b>Settings</b>: what needs you first, then everything else</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/memory-dark.webp" width="100%" alt="The Memory page in the dark theme, with a project note open">
      <br><sub><b>Dark theme</b>: a project note</sub>
    </td>
  </tr>
</table>

## Your notes stay yours

- **Only you get in.** Only your GitHub account can open the memory or connect an assistant, and every connection needs your consent.
- **Nobody in between.** The notes live in your private GitHub, and the server runs on your Cloudflare account. The project has no server of its own for them to pass through, and there's no subscription.
- **Nothing gets lost.** Every change is saved with who made it, and the history keeps every version.
- **Search by meaning stays in your account.** It uses Cloudflare's AI inside your own Cloudflare account; turn it off in Settings and search works by keyword only.
- **Open source.** The code is public (MIT): [Technical details](TECHNICAL.md#security) explain how each part is protected.

## Updates

When a new version is out, a dot appears on **Settings**, and **Settings → Version** shows what's new and how to update; a security fix also shows a notice on the other pages. To get an email as well, open this repository on GitHub and choose **Watch → Custom → Releases**. Updating keeps your memory, your connected assistants and your settings as they are.

- **Installed with the Deploy button:** turn on one-click updates once. On GitHub, open the memory's app (Settings → Applications → Installed GitHub Apps → Configure), add your copy of the project under *Repository access* (usually called `one-ai-memory`), and save; Settings → Version shows the same steps. From then on each new version is one click: **Update**, and Cloudflare publishes it in 1 to 3 minutes.
- **Installed from a terminal:** run `npm run update` in the project folder.

### Update by hand

For a version marked *steps by hand*, or an update too large for one click: on the [releases page](https://github.com/AndrianLeah/one-ai-memory/releases), download `one-ai-memory-<version>.tar.gz` and extract it. In your copy of the project on GitHub, choose **Add file → Upload files**, drag in everything you extracted except `one-ai-memory-release.json` and `wrangler.jsonc`, and commit to the main branch; Cloudflare publishes it in a few minutes. Then do any steps the release notes give. If they say `wrangler.jsonc` changed, make the same change in yours by hand.

Doing it with git, or coming from 0.1.0: see [Technical details](TECHNICAL.md#update-with-git).

## Disconnect or start over

- **One assistant:** open its page in Assistants and press *Disconnect*. Connections unused for 90 days expire by themselves.
- **Everything, right now:** on GitHub, suspend or uninstall the memory's app (Settings → Applications → Installed GitHub Apps). Your notes stay in your repository.
- **Start over:** see [Technical details](TECHNICAL.md#start-over).

## Languages

English, Italian, Spanish, Brazilian Portuguese, French, German, Japanese, Korean and Simplified Chinese, for the interface and for the memory itself: its folder and file names, starter notes and section headings. A memory is written in the language the interface was in when it was created. To add a language, see [CONTRIBUTING](CONTRIBUTING.md#add-a-language).

## More

- [Technical details](TECHNICAL.md): how it works inside, search by meaning, security, installing from a terminal or by hand, updating with git.
- [Contributing](CONTRIBUTING.md): the code's layout, tests, releases.
- [MIT license](LICENSE) © Andrian Leah. Copies must keep the copyright notice and the license.
