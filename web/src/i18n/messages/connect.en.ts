/** English texts for the "connect" part of the interface: same keys as connect.it.ts. */
import type { connectIt } from "./connect.it.ts";

export const connectEn: Record<keyof typeof connectIt, string> = {
  // ---- page "Connect an assistant" ----
  "connect.title": "Connect an assistant",
  "connect.lede": "Pick the app you use and I'll set up the connection. All that's left for you is to allow access and sign in with GitHub.",
  "connect.back": "Connections",
  "connect.backLabel": "Back to Connections",

  // ---- picker ----
  "connect.listLabel": "Apps to connect",
  "connect.group.claude": "Claude",
  "connect.group.chatgpt": "ChatGPT",
  "connect.group.gemini": "Gemini",
  "connect.group.copilot": "GitHub Copilot",
  "connect.group.other": "Other apps",
  "connect.effort.click": "One click",
  "connect.effort.command": "One command",
  "connect.effort.steps": "A few steps",
  "connect.placesLabel": "Where you use {app}",

  // ---- shared pieces of the instructions ----
  "connect.copy": "Copy",
  "connect.copied": "Copied",
  "connect.copyFailed": "Couldn't copy: the text is selected, so you can copy it yourself.",
  "connect.newTab": "(opens in a new tab)",
  "connect.manual": "Prefer to do it by hand?",
  "connect.open": "Open {app} with everything filled in",
  "connect.openText": "The memory's name and address are already there: press “{button}”.",
  "connect.addTo": "Add to {app}",
  "connect.signIn": "Sign in with GitHub",
  "connect.signInText": "With the GitHub account that owns the memory.",
  "connect.allowStep": "Allow access and sign in with GitHub",
  "connect.consent": "Give the connection a name, such as “{example}”, and press “Allow”.",
  "connect.browserSignIn": "{app} opens your browser: give the connection a name, such as “{example}”, press “Allow” and sign in with GitHub.",
  "connect.delegateTitle": "Let {app} do it",
  "connect.delegateText": "Paste this message into {app}: it adds the memory and tells you when to sign in with GitHub.",
  "connect.orCommand": "Or run the command yourself in the terminal",
  "connect.orCommands": "Or run the two commands yourself in the terminal",
  "connect.orFile": "Or add it to the file {path}",
  "connect.address": "The memory's address",

  // ---- the optional custom instruction ----
  "connect.prefs.title": "Optional: one line in your preferences",
  "connect.prefs.titleIn": "Optional: one line in {file}",
  "connect.prefs.instruction":
    "At the start of every conversation, call the memory_context tool from my memory and follow the rules it returns.",

  // ---- the check at the end of every guide ----
  "connect.check.waiting": "Waiting for the connection…",
  "connect.check.waitingText": "This page notices by itself when {app} connects.",
  "connect.check.waitingCall": "Waiting for the first call",
  "connect.check.waitingCallText": "Start a task with {app}: this page notices by itself.",
  "connect.check.connected": "Connected: {name}",
  "connect.check.called": "Connected: {name} called the memory",
  "connect.check.connectedText": "It's in {connections}.",
  "connect.check.connections": "Connections",
  "connect.check.stopped": "I don't see the connection yet",
  "connect.check.stoppedText": "I stopped checking after 10 minutes. If you've finished the steps, check again.",
  "connect.check.again": "Check again",

  // ---- tokens, for agents that work without a browser ----
  "connect.token.title": "Create a token",
  "connect.token.text": "Its name is already filled in: you'll see it in Connections and in the changes it saves.",
  "connect.token.nameLabel": "Token name",
  "connect.token.create": "Create the token",
  "connect.token.created": "Token “{name}” created: it's in Connections.",
  "connect.token.failed": "The token wasn't created: {error}",
  "connect.token.onlyNow": "You only see the token now: copy it.",
  "connect.token.noteLead": "The token opens your memory to whoever reads it.",
  "connect.token.note":
    "In the agent, the agent and whatever it runs can read it: give it only the access it needs (Access, in Connections) and revoke it if in doubt.",

  // ---- the AGENTS.md step of the cloud guides ----
  "connect.agents.title": "Add the memory to AGENTS.md",
  "connect.agents.text":
    "At the root of the repository the agent works on, then commit and push: a cloud agent reads the repository, not your computer.",
  "connect.agents.message": "Add this section to AGENTS.md at the root of this repository, then commit and push:",
  "connect.agents.messageShown":
    "Or ask the assistant on your computer: “Add the section above to AGENTS.md at the root of this repository, then commit and push.”",

  // ---- Claude ----
  "connect.claude.sub": "App and web",
  "connect.claude.desc": "One connection per account: it works on the web, in the desktop app and on your phone.",
  "connect.claude.add": "Add",
  "connect.claude.step2": "Name the connection and press “Allow”",
  "connect.claude.step2Text": "For example “Claude work”: you'll see that name next to every change it makes.",
  "connect.claude.prefs": "Paste it into Claude, in Settings › Profile: then it checks the memory even when you don't ask.",
  "connect.claude.noteAccounts": "Two Claude accounts? Repeat with the other one: each account is a connection of its own, with its own name.",
  "connect.claude.noteCode": "Claude Code finds the connection by itself if you use it with the same account.",
  "connect.claude.noteNoForm":
    "If Claude opens without the form, your account can't add a custom connector: the Free plan allows only one, and on Team and Enterprise plans an organization owner adds it.",

  // ---- Claude Code ----
  "connect.claudeCode.sub": "In the terminal",
  "connect.claudeCode.desc": "One command, and the connection works in all your projects.",
  "connect.claudeCode.delegate":
    "Add the remote MCP server “memory” at {url} to your user configuration: run {command}. Then install the One AI Memory plugin: run {marketplace} and {install}. Finally remind me to type /mcp and pick memory to sign in with GitHub, and to reopen Claude Code.",
  "connect.claudeCode.mcp": "Type {cmd} and pick memory",
  "connect.claudeCode.mcpText": "Your browser opens: give the connection a name, such as “Claude Code”, press “Allow” and sign in with GitHub.",
  "connect.claudeCode.reopen": "Reopen Claude Code",
  "connect.claudeCode.reopenText":
    "So the plugin starts: at every session it reads your rules and the project of the folder you're in, and after a commit it saves what it learned.",
  "connect.claudeCode.then":
    "Then type {cmd} in Claude Code and pick memory. Your browser opens: give the connection a name, such as “Claude Code”, press “Allow” and sign in with GitHub.",
  "connect.claudeCode.plugin": "Then add the plugin, so Claude Code reads the memory by itself",
  "connect.claudeCode.note": "Already connected Claude with the account you use in Claude Code? Then Claude Code finds the connection by itself.",
  "connect.claudeCode.node": "The plugin needs Node.js. With the plugin you don't need the line in your preferences.",

  // ---- Claude Code on the web ----
  "connect.claudeCodeWeb.name": "Claude Code on the web",
  "connect.claudeCodeWeb.sub": "In the cloud",
  "connect.claudeCodeWeb.desc": "Claude Code sessions on the web use Claude's connection: if you made it with the same account, just turn it on.",
  "connect.claudeCodeWeb.step1": "Connect Claude, if you haven't yet",
  "connect.claudeCodeWeb.step1Text": "With the account you use on claude.ai/code: Claude Code on the web uses that connection.",
  "connect.claudeCodeWeb.step2": "Turn the memory on in the session",
  "connect.claudeCodeWeb.step2Text": "In Claude Code on the web, turn One AI Memory on among the session's connectors.",
  "connect.claudeCodeWeb.prefs": "At the root of the repository, then commit and push: the cloud session reads the repository, not your computer.",
  "connect.claudeCodeWeb.note": "No token needed: it uses the Claude connection made with the same account.",

  // ---- ChatGPT ----
  "connect.chatgpt.sub": "On the website",
  "connect.chatgpt.desc": "It connects from the ChatGPT website, with a few more steps.",
  "connect.chatgpt.action": "Open ChatGPT",
  "connect.chatgpt.step1": "Open the plugins page",
  "connect.chatgpt.step1Text": "On the web, with a Business, Enterprise or Edu account.",
  "connect.chatgpt.step2": "Press + and choose “Add custom MCP server”",
  "connect.chatgpt.step2Text": "Fill in the form: name “One AI Memory”, OAuth authentication and this address.",
  "connect.chatgpt.step3": "Press “Create” and install the plugin",
  "connect.chatgpt.step3Text": "Accept the warning. Then give the connection a name, such as “ChatGPT”, press “Allow” and sign in with GitHub.",
  "connect.chatgpt.prefs":
    "Paste it into ChatGPT, in Settings › Personalization › Custom instructions: then it checks the memory even when you don't ask.",
  "connect.chatgpt.notePlans": "Full read and write access needs a Business, Enterprise or Edu plan: on Pro, ChatGPT can only read.",
  "connect.chatgpt.noteWeb": "It works on the web only, not in the mobile app.",

  // ---- Codex ----
  "connect.codex.sub": "Terminal and app",
  "connect.codex.desc": "The terminal, the editor extension and the ChatGPT app share one configuration: set it up once.",
  "connect.codex.delegate":
    "Add the remote MCP server “memory” at {url} to your user configuration: run {command}, then {login}. Tell me when I need to sign in with GitHub.",
  "connect.codex.prefs": "Paste it into the file {file}: then Codex checks the memory even when you don't ask.",

  // ---- Codex cloud ----
  "connect.codexCloud.sub": "In the cloud",
  "connect.codexCloud.desc": "Codex agents in the cloud use a token: you create it here, put it in the environment and add the memory to AGENTS.md.",
  "connect.codexCloud.step2": "Add the secret to the environment",
  "connect.codexCloud.step2Text":
    "In the Codex cloud environment, add an “HTTP secret”: {variable} as its Key, the token as its value, and {host} under “Allowed domains”.",

  // ---- Gemini CLI · Antigravity ----
  "connect.gemini.sub": "On your computer",
  "connect.gemini.desc": "Gemini CLI connects with one command, Antigravity with one entry in its configuration file.",
  "connect.gemini.agent": "Gemini CLI or Antigravity",
  "connect.gemini.delegate":
    "Add the remote MCP server “memory” at {url} to your user configuration: in Gemini CLI run {command}; in Antigravity add it to {file} under the serverUrl key. Then tell me how to sign in with GitHub.",
  "connect.gemini.signIn": "In Gemini CLI type {cmd}, in Antigravity follow its prompt: give the connection a name, press “Allow” and sign in with GitHub.",
  "connect.gemini.prefs": "Paste it into the file {file}: then it checks the memory even when you don't ask.",
  "connect.gemini.then": "Then, inside Gemini CLI, type {cmd} and sign in with GitHub.",
  "connect.gemini.file": "For Antigravity, in the file {path}",
  "connect.gemini.note": "Google has moved personal plans from Gemini CLI to Antigravity.",

  // ---- Antigravity remote agents ----
  "connect.antigravityCloud.name": "Antigravity remote agents",
  "connect.antigravityCloud.sub": "In the cloud",
  "connect.antigravityCloud.desc":
    "Antigravity's remote agents use a token: you create it here, put it in the project's network secrets and add the memory to AGENTS.md.",
  "connect.antigravityCloud.step2": "Add the network secret",
  "connect.antigravityCloud.step2Text":
    "In Antigravity: Project Settings › Environment › Network secrets › Add secret. Type “Bearer token”, host {host}, the token as its value.",

  // ---- GitHub Copilot ----
  "connect.copilot.prefsTitle": "Optional: one line in Copilot's instructions",
  "connect.copilot.prefs": "Paste it into Copilot's custom instructions: then it checks the memory even when you don't ask.",

  // ---- VS Code ----
  "connect.vscode.sub": "In the editor",
  "connect.vscode.desc": "One click adds the memory to GitHub Copilot in VS Code.",
  "connect.vscode.note": "With Copilot Business or Enterprise, an admin may need to allow MCP servers first.",

  // ---- Copilot CLI ----
  "connect.copilotCli.sub": "In the terminal",
  "connect.copilotCli.desc": "Copilot in the terminal: one command, and the connection works in all your projects.",
  "connect.copilotCli.delegate":
    "Add the remote MCP server “memory” at {url} to your user configuration: run {command}. Tell me when I need to sign in with GitHub.",

  // ---- Copilot cloud agent ----
  "connect.copilotCloud.sub": "In the cloud",
  "connect.copilotCloud.desc": "Copilot's agent on GitHub uses a token: you create it here, save it among the repository's secrets and add the MCP server.",
  "connect.copilotCloud.step2": "Save it among the repository's secrets",
  "connect.copilotCloud.step2Text":
    "On GitHub, in the repository: Settings › Secrets and variables › Agents › New repository secret. Name {secret}, the token as its value.",
  "connect.copilotCloud.step3": "Add the MCP server",
  "connect.copilotCloud.step3Text": "Still in the repository: Settings › Copilot › MCP servers. Paste this configuration and save.",

  // ---- Cursor · Grok Build ----
  "connect.cursor.sub": "Code editor",
  "connect.cursor.desc": "One click in the editor, or one command in the terminal with Grok Build.",
  "connect.cursor.editor": "the editor",
  "connect.cursor.action": "Add to your editor",
  "connect.cursor.prefsTitle": "Optional: one line in the rules",
  "connect.cursor.prefs": "Paste it into Cursor, in Settings › Rules, among the user rules: then it checks the memory even when you don't ask.",
  "connect.cursor.grok": "With Grok Build, one command in the terminal",
  "connect.cursor.note": "Cursor is now called Grok Build: these steps work under either name.",

  // ---- LM Studio ----
  "connect.lmstudio.sub": "Local models",
  "connect.lmstudio.desc": "The models you run on your own computer read and write the same memory too.",
  "connect.lmstudio.prefsTitle": "Optional: one line in the system prompt",
  "connect.lmstudio.prefs": "Paste it into the model's system prompt: then it checks the memory even when you don't ask.",
  "connect.lmstudio.note": "Pick a model that can use tools: the others can't see the memory.",

  // ---- another cloud agent (a token instead of OAuth) ----
  "connect.cloud.name": "Another cloud agent",
  "connect.cloud.sub": "Cursor and others",
  "connect.cloud.desc": "For agents that work without a browser, like Cursor's cloud agents: they connect with a token you create here.",
  "connect.cloud.agent": "the agent",
  "connect.cloud.tokenName": "Cloud agent",
  "connect.cloud.tokenText": "Name it after the agent or the project: you'll see the name in Connections and in the changes it saves.",
  "connect.cloud.step2": "Give the agent the token",
  "connect.cloud.step2Text":
    "If the app has network secrets, add a Bearer one for {host}; otherwise create the variable {variable}. Let the agent reach your server, POST requests included.",
  "connect.cloud.agentsText":
    "At the root of the repository the agent works on, then commit and push. If the app loads MCP servers with a header, you can use the address with {header} and the token instead.",
  "connect.cloud.md.title": "Shared memory (One AI Memory)",
  "connect.cloud.md.when":
    "If the memory's tools (memory_context…) aren't available in this session, call them with curl as below; if the call fails, carry on without the memory and say so once.",
  "connect.cloud.md.start": "At the start of every task, call memory_context (with \"project\" if you know it) and follow the rules it returns.",
  "connect.cloud.md.during": "When you need past context, use memory_search and memory_read.",
  "connect.cloud.md.end": "Before you finish, save what you learned, as those rules say.",
  "connect.cloud.md.tools": "tools/list lists every tool.",
  "connect.cloud.md.call": "Each call is one command; change name and arguments:",

  // ---- another app ----
  "connect.other.name": "Another app",
  "connect.other.sub": "Zed, Warp, Raycast, Devin…",
  "connect.other.desc": "Any app that can connect a remote MCP server with OAuth sign-in will do.",
  "connect.other.app": "the app",
  "connect.other.step1": "Copy the memory's address",
  "connect.other.step1Text": "Paste it wherever the app asks for the address of a remote MCP server.",
  "connect.other.step2Text": "The first time the app connects, give the connection a name and press “Allow”.",
  "connect.other.prefs": "Paste it into the app's custom instructions: then it checks the memory even when you don't ask.",
  "connect.other.json": "If the app uses a JSON file",
  "connect.other.devin": "Devin, in the terminal",
  "connect.other.zed": "Zed, in the file {path}",
  "connect.other.noteOauth":
    "The server supports OAuth with dynamic client registration, so any app with remote MCP and OAuth sign-in works.",
};
