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
  "connect.group.click": "One click",
  "connect.group.command": "One command",
  "connect.group.steps": "A few steps",

  // ---- shared pieces of the instructions ----
  "connect.copy": "Copy",
  "connect.copied": "Copied",
  "connect.copyFailed": "Couldn't copy: the text is selected, so you can copy it yourself.",
  "connect.newTab": "(opens in a new tab)",
  "connect.manual": "Prefer to do it by hand?",
  "connect.readyIn2": "Ready in two steps",
  "connect.readyIn3": "Ready in three steps",
  "connect.readyIn5": "Ready in five steps",
  "connect.addTo": "Add to {app}",
  "connect.prefilled": "{app} opens with the “memory” server already set up.",
  "connect.prefilledStep": "The name and address are already filled in: nothing to copy.",
  "connect.signIn": "Sign in with GitHub",
  "connect.allowStep": "Allow access and sign in with GitHub",
  "connect.consent": "Give the connection a name, such as “{example}”, and press “Allow”.",
  "connect.firstTime": "The first time, {app} opens your browser: give the connection a name, such as “{example}”, press “Allow” and sign in with GitHub.",
  "connect.delegateTitle": "Let {app} do it",
  "connect.delegateText": "Paste this message into {app}: it sets itself up, then asks you to sign in with GitHub.",
  "connect.orCommand": "Or run the command yourself in the terminal",
  "connect.orCommands": "Or run the two commands yourself in the terminal",
  "connect.orFile": "Or add it to the file {path}",

  // ---- the optional custom instruction ----
  "connect.prefs.title": "One line in your preferences (optional)",
  "connect.prefs.text":
    "Paste it into the app's custom instructions, or into the instructions file of terminal assistants (CLAUDE.md, AGENTS.md, GEMINI.md), so the assistant checks the memory even when you don't ask it to.",
  "connect.prefs.instruction":
    "At the start of every conversation, call the memory_context tool from my memory and follow the rules it returns.",

  // ---- Claude ----
  "connect.claude.sub": "Web, desktop app and phone",
  "connect.claude.desc": "One connection per account: it works on the web, in the desktop app and on your phone.",
  "connect.claude.actionText": "Claude opens with the name and address already filled in.",
  "connect.claude.step1": "Press “Add” in Claude",
  "connect.claude.step2": "Name the connection and press “Allow”",
  "connect.claude.step2Text": "For example “Claude work”. You'll see that name next to every change it makes.",
  "connect.claude.step3Text": "Done: Claude reads and writes your memory, and the connection shows up in Connections.",
  "connect.claude.noteAccounts": "Two Claude accounts? Repeat with the other one: each account is a connection of its own, with its own name.",
  "connect.claude.noteCode": "Claude Code finds the connection by itself if you use it with the same account.",
  "connect.claude.noteNoForm": "If Claude opens without the form, your account can't add a custom connector: the Free plan allows only one, and on Team and Enterprise plans an organization owner adds it.",

  // ---- Cursor · Grok Build ----
  "connect.cursor.sub": "Code editor",
  "connect.cursor.desc": "One click in the editor, or one command in the terminal with Grok Build.",
  "connect.cursor.actionText": "The editor opens with the “memory” server already set up.",
  "connect.cursor.action": "Add to your editor",
  "connect.cursor.step1": "Confirm the install in the editor",
  "connect.cursor.step1Text": "The name and address are already filled in: just press “Install”.",
  "connect.cursor.delegate":
    "Add the remote MCP server “memory” at {url} to your user configuration: run {command}. Tell me when I need to sign in with GitHub.",
  "connect.cursor.note": "Cursor is now called Grok Build: these steps work under either name.",

  // ---- VS Code ----
  "connect.vscode.sub": "With GitHub Copilot",
  "connect.vscode.desc": "One click adds the memory to GitHub Copilot in VS Code; Copilot CLI takes one command.",
  "connect.vscode.step1": "Press “Install” in VS Code",
  "connect.vscode.cli": "For Copilot CLI, one command in the terminal",
  "connect.vscode.note": "With Copilot Business or Enterprise, an admin may need to allow MCP servers first.",

  // ---- LM Studio ----
  "connect.lmstudio.sub": "Models on your computer",
  "connect.lmstudio.desc": "The models you run on your own computer read and write the same memory too.",
  "connect.lmstudio.step1": "Confirm the install in LM Studio",
  "connect.lmstudio.note": "Pick a model that can use tools: the others can't see the memory.",

  // ---- Claude Code ----
  "connect.claudeCode.sub": "In the terminal",
  "connect.claudeCode.desc": "One command, and the connection works in all your projects.",
  "connect.claudeCode.delegate":
    "Add the remote MCP server “memory” at {url} to your user configuration: run {command}. Then install the One AI Memory plugin: run {marketplace} and {install}. Finally remind me to type /mcp and pick memory to sign in with GitHub, and to reopen Claude Code.",
  "connect.claudeCode.then":
    "Then type {cmd} in Claude Code and pick memory. Your browser opens: give the connection a name, such as “Claude Code”, press “Allow” and sign in with GitHub.",
  "connect.claudeCode.note": "Already connected Claude with the account you use in Claude Code? Then Claude Code finds the connection by itself.",
  "connect.claudeCode.plugin": "Then add the plugin, so Claude Code reads the memory by itself",
  "connect.claudeCode.pluginAfter":
    "At the start of every session Claude Code reads your rules and the project of the folder you're in, and after a commit it stops once to save what it learned. With the plugin you don't need the line in your preferences. It needs Node.js.",

  // ---- Codex ----
  "connect.codex.sub": "Terminal, editor and ChatGPT app",
  "connect.codex.desc": "The terminal, the editor extension and the ChatGPT app share one configuration: set it up once.",
  "connect.codex.delegate":
    "Add the remote MCP server “memory” at {url} to your user configuration: run {command}, then {login}. Tell me when I need to sign in with GitHub.",

  // ---- Gemini CLI · Antigravity ----
  "connect.gemini.sub": "In the terminal",
  "connect.gemini.desc": "Gemini CLI connects with one command, Antigravity with one entry in its configuration file.",
  "connect.gemini.agent": "Gemini CLI or Antigravity",
  "connect.gemini.delegate":
    "Add the remote MCP server “memory” at {url} to your user configuration: in Gemini CLI run {command}; in Antigravity add it to {file} under the serverUrl key. Then tell me how to sign in with GitHub.",
  "connect.gemini.then": "Then, inside Gemini CLI, type {cmd} and sign in with GitHub.",
  "connect.gemini.file": "For Antigravity, in the file {path}",
  "connect.gemini.note": "Google has moved personal plans from Gemini CLI to Antigravity.",

  // ---- ChatGPT ----
  "connect.chatgpt.sub": "Business, Enterprise and Edu plans",
  "connect.chatgpt.desc": "It connects from the ChatGPT website, with a few more steps.",
  "connect.chatgpt.actionText": "ChatGPT opens on the web, on the plugins page.",
  "connect.chatgpt.action": "Open ChatGPT",
  "connect.chatgpt.step1": "Open the plugins page",
  "connect.chatgpt.step2": "Press + and choose “Add custom MCP server”",
  "connect.chatgpt.step3": "Fill in the form",
  "connect.chatgpt.step3Text": "Name “One AI Memory”, OAuth authentication and this address:",
  "connect.chatgpt.step4": "Accept the warning and press “Create”",
  "connect.chatgpt.step4Text": "Then install the plugin.",
  "connect.chatgpt.notePlans": "Full read and write access needs a Business, Enterprise or Edu plan: on Pro, ChatGPT can only read.",
  "connect.chatgpt.noteWeb": "It works on the web only, not in the mobile app.",

  // ---- Cloud agents (a token instead of OAuth) ----
  "connect.cloud.name": "Cloud agents",
  "connect.cloud.sub": "Codex cloud, Antigravity and more",
  "connect.cloud.desc": "For agents that work without a browser, like Codex cloud and Antigravity's remote agents: they connect with a token you create here.",
  "connect.cloud.createTitle": "Create a token",
  "connect.cloud.createText": "Name it after the agent or the project: you'll see the name in Connections and in the changes it saves.",
  "connect.cloud.nameLabel": "Token name",
  "connect.cloud.namePlaceholder": "For example: Codex cloud · blog",
  "connect.cloud.create": "Create the token",
  "connect.cloud.createdTitle": "Token created: copy it now",
  "connect.cloud.createdText": "You only see it now. In the agent it goes in the variable {variable} (step 1).",
  "connect.cloud.createAnother": "Create another token",
  "connect.cloud.step1": "Put the token in the agent's environment",
  "connect.cloud.step1Text": "Create the variable {variable} with the token as its value. A variable, not a secret: Codex cloud removes secrets before the agent starts.",
  "connect.cloud.step2": "Let it reach your server",
  "connect.cloud.step2Text": "Turn on the agent's internet access, at least for {host}, POST requests included.",
  "connect.cloud.agentsLabel": "Then add this to AGENTS.md, in the project's folder",
  "connect.cloud.noteLead": "The token opens your memory to whoever reads it.",
  "connect.cloud.note":
    "In the agent, the agent and whatever it runs can read it: give it only the access it needs (Access, in Connections) and revoke it if in doubt. An app that loads MCP servers with a header can use it instead of curl: {header} followed by the token.",
  "connect.cloud.md.title": "Shared memory (One AI Memory)",
  "connect.cloud.md.when": "Only when the variable {variable} is set.",
  "connect.cloud.md.start": "At the start of every task, call memory_context (with \"project\" if you know it) and follow the rules it returns.",
  "connect.cloud.md.during": "When you need past context, use memory_search and memory_read.",
  "connect.cloud.md.end": "Before you finish, save what you learned, as those rules say.",
  "connect.cloud.md.tools": "tools/list lists every tool.",
  "connect.cloud.md.call": "Each call is one command; change name and arguments:",

  // ---- another app ----
  "connect.other.name": "Another app",
  "connect.other.sub": "Zed, Warp, Raycast, Devin…",
  "connect.other.desc": "Any app that can connect a remote MCP server with OAuth sign-in will do.",
  "connect.other.cardTitle": "The address to add",
  "connect.other.cardText": "Paste it wherever the app asks for the address of a remote MCP server.",
  "connect.other.json": "If the app uses a JSON file",
  "connect.other.devin": "Devin, in the terminal",
  "connect.other.zed": "Zed, in the file {path}",
  "connect.other.noteFirst": "The first time the app connects, give the connection a name, press “Allow” and sign in with GitHub.",
  "connect.other.noteOauth":
    "The server supports OAuth with dynamic client registration, so any app with remote MCP and OAuth sign-in works.",
};
