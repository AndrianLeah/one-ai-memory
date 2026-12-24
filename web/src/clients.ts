/**
 * The apps that can use the memory, and how to connect each one ("Connect an assistant"
 * and the setup wizard's last step). They are grouped by assistant (Claude, ChatGPT,
 * Gemini, GitHub Copilot, other apps); within a group each app is one place you use that
 * assistant, and its guide opens with tabs for the group's other places. Every guide is one
 * numbered path of at most four steps, then a live check, then today's alternatives under
 * "Prefer to do it by hand?", then notes.
 *
 * Every guide is built from the MCP URL and the interface language: texts come from the
 * t() it receives, so call it again after a language change (components get t from useT(),
 * which re-renders them).
 *
 * The server is called "memory" in the apps' configurations, in every language, and the
 * assistants' messages refer to it by that name. Claude's link names it "One AI Memory"
 * instead, so the custom instruction (connect.prefs.instruction) names no server: it asks
 * for the memory's memory_context tool.
 */

import type { t as translate } from "./i18n/translate.ts";

export type Translate = typeof translate;

/** The server's name in every app's configuration. */
export const SERVER_NAME = "memory";

export type ClientId =
  | "claude"
  | "claude-code"
  | "claude-code-web"
  | "chatgpt"
  | "codex"
  | "codex-cloud"
  | "gemini"
  | "antigravity-cloud"
  | "vscode"
  | "copilot-cli"
  | "copilot-cloud"
  | "cursor"
  | "lmstudio"
  | "cloud"
  | "other";

/** The client's segment in the dictionary keys (connect.<key>.sub, connect.<key>.desc). */
type ClientKey =
  | "claude"
  | "claudeCode"
  | "claudeCodeWeb"
  | "chatgpt"
  | "codex"
  | "codexCloud"
  | "gemini"
  | "antigravityCloud"
  | "vscode"
  | "copilotCli"
  | "copilotCloud"
  | "cursor"
  | "lmstudio"
  | "cloud"
  | "other";

/** The assistant a client belongs to: the picker's groups, and the tabs of a guide. */
export type ClientGroup = "claude" | "chatgpt" | "gemini" | "copilot" | "other";

/** The groups in the picker, in order. "other" has no tabs: its apps aren't one assistant. */
export const GROUPS: readonly ClientGroup[] = ["claude", "chatgpt", "gemini", "copilot", "other"];

/** How much connecting takes: the tag on each row of the picker. */
export type Effort = "click" | "command" | "steps";

/**
 * How the guide's check tells that the connection works (pages/connect/connected.ts):
 * "new", an OAuth connection that wasn't there when the guide opened; "token", the token made
 * in the guide has called the memory; "used", an OAuth connection that was already there has
 * called it again (Claude Code on the web uses the Claude connection). "new" and "used" want an
 * app of the same assistant.
 */
export type Check = "new" | "token" | "used";

/** A text whose {placeholders} listed in `code` are shown as inline code. */
export interface Rich {
  text: string;
  code: Record<string, string>;
}

export type Text = string | Rich;

/** A box with something to copy: code in the mono face, or a sentence (`prose`). */
export interface Copy {
  value: string;
  prose?: boolean;
  /** The step's main thing to copy: a primary button. */
  primary?: boolean;
  /** What the box shows when the copy holds more (a message followed by a whole section). */
  shown?: string;
}

export interface Step {
  title: Text;
  text?: Text;
  /** The step's button: opens the app with everything filled in, or its page (new tab for https). */
  action?: { label: string; href: string };
  copy?: Copy[];
  /** The step creates the guide's token (POST /api/connections/tokens), its name filled in. */
  token?: { name: string };
  /** What to copy once the guide's token exists; the token is shown only then. */
  uses?: (token: string) => Copy[];
}

/** One alternative under "Prefer to do it by hand?": a label, one box per snippet, an optional line after. */
export interface Manual {
  label: Text;
  snippets: string[];
  after?: Text;
}

export interface Guide {
  steps: Step[];
  check: Check;
  manual?: Manual[];
  note?: { lead?: Text; lines: Text[] };
}

export interface Client {
  /** Also the URL hash that selects it (#claude, #codex-cloud…). */
  id: ClientId;
  key: ClientKey;
  group: ClientGroup;
  effort: Effort;
  name: (t: Translate) => string;
  /** The app in the check's sentences ("…when {app} connects"), when not its name. */
  short?: (t: Translate) => string;
  /**
   * The names the app connects with, and what its owner may call it. Not for the places that come in
   * with a token or with another app's connection. The first client that matches is the one.
   */
  matches?: RegExp;
  initials: string;
  /** Avatar background and initials color (CSS values from tokens.css). */
  color: string;
  ink: string;
  guide: (url: string, t: Translate) => Guide;
}

// ---- links, commands and files ----------------------------------------------------------

/** Base64 of a UTF-8 string (btoa alone only takes Latin-1). */
function base64(text: string): string {
  let binary = "";
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

const json = (value: unknown) => JSON.stringify(value, null, 2);
const rich = (text: string, code: Record<string, string>): Rich => ({ text, code });

export const links = {
  claude: (url: string) =>
    `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=One%20AI%20Memory&connectorUrl=${encodeURIComponent(url)}`,
  cursor: (url: string) => `cursor://anysphere.cursor-deeplink/mcp/install?name=${SERVER_NAME}&config=${encodeURIComponent(base64(JSON.stringify({ url })))}`,
  vscode: (url: string) => `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: SERVER_NAME, type: "http", url }))}`,
  lmstudio: (url: string) => `lmstudio://add_mcp?name=${SERVER_NAME}&config=${encodeURIComponent(base64(JSON.stringify({ url })))}`,
  chatgpt: "https://chatgpt.com/plugins",
};

const commands = {
  claudeCode: (url: string) => `claude mcp add --transport http --scope user ${SERVER_NAME} ${url}`,
  claudeCodeLogin: "/mcp",
  /** The Claude Code plugin (plugins/claude-code), from the marketplace in this project's repository. */
  claudeCodeMarketplace: "claude plugin marketplace add AndrianLeah/one-ai-memory",
  claudeCodePlugin: "claude plugin install one-ai-memory@one-ai-memory",
  codex: (url: string) => `codex mcp add ${SERVER_NAME} --url ${url}`,
  codexLogin: `codex mcp login ${SERVER_NAME}`,
  gemini: (url: string) => `gemini mcp add --transport http -s user ${SERVER_NAME} ${url}`,
  geminiLogin: `/mcp auth ${SERVER_NAME}`,
  grok: (url: string) => `grok mcp add --transport http ${SERVER_NAME} ${url}`,
  copilot: (url: string) => `copilot mcp add --transport http ${SERVER_NAME} ${url}`,
  devin: (url: string) => `devin mcp add ${SERVER_NAME} ${url} -s user`,
};

const files = {
  cursor: "~/.cursor/mcp.json",
  copilot: "~/.copilot/mcp-config.json",
  lmstudio: "mcp.json",
  codex: "~/.codex/config.toml",
  antigravity: "~/.gemini/config/mcp_config.json",
  zed: "settings.json",
};

/** Where a cloud agent keeps its token (the AGENTS.md block reads it from there). */
export const TOKEN_VARIABLE = "ONE_AI_MEMORY_TOKEN";

/** The repository secret Copilot's cloud agent hands to MCP servers (its name must start with COPILOT_MCP_). */
export const COPILOT_SECRET = "COPILOT_MCP_ONE_AI_MEMORY_TOKEN";

const configs = {
  /** The common shape: Cursor, LM Studio and most apps. */
  generic: (url: string) => json({ mcpServers: { [SERVER_NAME]: { url } } }),
  copilot: (url: string) => json({ mcpServers: { [SERVER_NAME]: { type: "http", url } } }),
  /** Repository Settings › Copilot › MCP servers, for the cloud agent: the token comes from the repository secret. */
  copilotCloud: (url: string) =>
    json({ mcpServers: { [SERVER_NAME]: { type: "http", url, headers: { Authorization: `Bearer $${COPILOT_SECRET}` }, tools: ["*"] } } }),
  codex: (url: string) => `[mcp_servers.${SERVER_NAME}]\nurl = ${JSON.stringify(url)}`,
  antigravity: (url: string) => json({ mcpServers: { [SERVER_NAME]: { serverUrl: url } } }),
  zed: (url: string) => `"context_servers": ${json({ [SERVER_NAME]: { url } })}`,
};

/** The server's host, for "allow internet access to …". */
function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/**
 * The block an agent reads in AGENTS.md: when to call which tool, and one curl template
 * for sessions where the memory's tools aren't loaded (a cloud agent). Stateless MCP takes
 * a single tools/call with no handshake, as long as Accept lists both types; the body is a
 * quoted heredoc, so quotes and $ in a note need no escaping. `header`: false for apps whose
 * network secret adds the Authorization header itself (Antigravity).
 */
export function agentsMd(url: string, t: Translate, header = true): string {
  const call = { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "memory_context", arguments: {} } };
  return [
    `## ${t("connect.cloud.md.title")}`,
    "",
    t("connect.cloud.md.when"),
    `- ${t("connect.cloud.md.start")}`,
    `- ${t("connect.cloud.md.during")}`,
    `- ${t("connect.cloud.md.end")}`,
    `- ${t("connect.cloud.md.tools")}`,
    "",
    t("connect.cloud.md.call"),
    "",
    `curl -sS ${url} \\`,
    ...(header ? [`  -H "Authorization: Bearer $${TOKEN_VARIABLE}" \\`] : []),
    `  -H "Content-Type: application/json" \\`,
    `  -H "Accept: application/json, text/event-stream" \\`,
    "  --data-binary @- <<'JSON'",
    JSON.stringify(call),
    "JSON",
  ].join("\n");
}

// ---- the steps every guide shares -------------------------------------------------------

/** Step 1 of the one-click apps: the app opens with the server already filled in. */
const openStep = (t: Translate, app: string, button: string, label: string, href: string): Step => ({
  title: t("connect.open", { app }),
  text: t("connect.openText", { button }),
  action: { label, href },
});

/** The consent page, then GitHub. */
const allowStep = (t: Translate, example: string): Step => ({ title: t("connect.allowStep"), text: t("connect.consent", { example }) });

/** Terminal agents set themselves up from a message. */
const delegateStep = (t: Translate, app: string, message: string): Step => ({
  title: t("connect.delegateTitle", { app }),
  text: t("connect.delegateText", { app }),
  copy: [{ value: message, prose: true, primary: true }],
});

/**
 * The message to paste into a new chat once an app is connected: the agent loads the memory,
 * writes the custom instruction into its own instructions file (or says where to paste it),
 * and says what it now knows. The same for every app; at the top of the page and as the last
 * step of every guide for an app on your computer or on the web.
 */
export const onboardMessage = (t: Translate) => t("connect.onboard.message", { instruction: t("connect.prefs.instruction") });

const onboardStep = (t: Translate): Step => ({ title: t("connect.onboard.step"), text: t("connect.onboard.text"), copy: [{ value: onboardMessage(t), prose: true }] });

/** A cloud session's optional last step: the custom instruction, committed where the agent reads it. */
const prefsStep = (t: Translate, title: Text, text: Text): Step => ({ title, text, copy: [{ value: t("connect.prefs.instruction"), prose: true }] });

const prefsIn = (t: Translate, file: string) => rich(t("connect.prefs.titleIn"), { file });

/** Step 1 of the cloud guides that need a token. */
const tokenStep = (t: Translate, name: string, text = t("connect.token.text")): Step => ({ title: t("connect.token.title"), text, token: { name } });

/** The last step of the cloud guides: the AGENTS.md block, and the same as a message for the assistant on your computer. */
function agentsStep(t: Translate, url: string, header: boolean, text: Text = t("connect.agents.text")): Step {
  const block = agentsMd(url, t, header);
  return {
    title: t("connect.agents.title"),
    text,
    copy: [{ value: block }, { value: `${t("connect.agents.message")}\n\n${block}`, prose: true, shown: t("connect.agents.messageShown") }],
  };
}

const tokenNote = (t: Translate) => ({ lead: t("connect.token.noteLead"), lines: [t("connect.token.note")] });

const orFile = (t: Translate, path: string) => rich(t("connect.orFile"), { path });

// ---- the clients ----------------------------------------------------------------------------

export const CLIENTS: readonly Client[] = [
  // ---- Claude ----
  {
    id: "claude",
    matches: /^(?!.*claude[ -]?code).*(?:claude|anthropic)/i,
    key: "claude",
    group: "claude",
    effort: "click",
    name: () => "Claude",
    initials: "Cl",
    color: "var(--ai-claude)",
    ink: "var(--brand-ink)",
    guide: (url, t) => ({
      steps: [
        openStep(t, "Claude", t("connect.claude.add"), t("connect.addTo", { app: "Claude" }), links.claude(url)),
        { title: t("connect.claude.step2"), text: t("connect.claude.step2Text") },
        { title: t("connect.signIn"), text: t("connect.signInText") },
        onboardStep(t),
      ],
      check: "new",
      manual: [{ label: t("connect.address"), snippets: [url] }],
      note: { lead: t("connect.claude.noteAccounts"), lines: [t("connect.claude.noteCode"), t("connect.claude.noteNoForm")] },
    }),
  },
  {
    id: "claude-code",
    matches: /claude[ -]?code/i,
    key: "claudeCode",
    group: "claude",
    effort: "command",
    name: () => "Claude Code",
    initials: "</>",
    color: "var(--ai-code)",
    ink: "var(--brand-ink)",
    guide: (url, t) => ({
      steps: [
        delegateStep(
          t,
          "Claude Code",
          t("connect.claudeCode.delegate", {
            url,
            command: commands.claudeCode(url),
            marketplace: commands.claudeCodeMarketplace,
            install: commands.claudeCodePlugin,
          }),
        ),
        { title: rich(t("connect.claudeCode.mcp"), { cmd: commands.claudeCodeLogin }), text: t("connect.claudeCode.mcpText") },
        { title: t("connect.claudeCode.reopen"), text: t("connect.claudeCode.reopenText") },
        onboardStep(t),
      ],
      check: "new",
      manual: [
        { label: t("connect.orCommand"), snippets: [commands.claudeCode(url)], after: rich(t("connect.claudeCode.then"), { cmd: commands.claudeCodeLogin }) },
        { label: t("connect.claudeCode.plugin"), snippets: [commands.claudeCodeMarketplace, commands.claudeCodePlugin] },
      ],
      note: { lead: t("connect.claudeCode.note"), lines: [t("connect.claudeCode.node")] },
    }),
  },
  {
    id: "claude-code-web",
    key: "claudeCodeWeb",
    group: "claude",
    effort: "steps",
    name: (t) => t("connect.claudeCodeWeb.name"),
    initials: "</>",
    color: "var(--ai-code)",
    ink: "var(--brand-ink)",
    guide: (url, t) => ({
      steps: [
        {
          title: t("connect.claudeCodeWeb.step1"),
          text: t("connect.claudeCodeWeb.step1Text"),
          action: { label: t("connect.addTo", { app: "Claude" }), href: links.claude(url) },
        },
        { title: t("connect.claudeCodeWeb.step2"), text: t("connect.claudeCodeWeb.step2Text") },
        prefsStep(t, prefsIn(t, "CLAUDE.md"), t("connect.claudeCodeWeb.prefs")),
      ],
      check: "used",
      note: { lines: [t("connect.claudeCodeWeb.note")] },
    }),
  },

  // ---- ChatGPT ----
  {
    id: "chatgpt",
    matches: /^(?!.*codex).*(?:chatgpt|openai|\bgpt)/i,
    key: "chatgpt",
    group: "chatgpt",
    effort: "steps",
    name: () => "ChatGPT",
    initials: "GPT",
    color: "var(--ai-chatgpt)",
    ink: "var(--brand-ink)",
    guide: (url, t) => ({
      steps: [
        { title: t("connect.chatgpt.step1"), text: t("connect.chatgpt.step1Text"), action: { label: t("connect.chatgpt.action"), href: links.chatgpt } },
        { title: t("connect.chatgpt.step2"), text: t("connect.chatgpt.step2Text"), copy: [{ value: url }] },
        { title: t("connect.chatgpt.step3"), text: t("connect.chatgpt.step3Text") },
        onboardStep(t),
      ],
      check: "new",
      note: { lead: t("connect.chatgpt.notePlans"), lines: [t("connect.chatgpt.noteWeb")] },
    }),
  },
  {
    id: "codex",
    matches: /codex/i,
    key: "codex",
    group: "chatgpt",
    effort: "command",
    name: () => "Codex",
    initials: "Cx",
    color: "var(--text-primary)",
    ink: "var(--surface-paper)",
    guide: (url, t) => ({
      steps: [
        delegateStep(t, "Codex", t("connect.codex.delegate", { url, command: commands.codex(url), login: commands.codexLogin })),
        { title: t("connect.signIn"), text: t("connect.browserSignIn", { app: "Codex", example: "Codex" }) },
        onboardStep(t),
      ],
      check: "new",
      manual: [
        { label: t("connect.orCommands"), snippets: [commands.codex(url), commands.codexLogin] },
        { label: orFile(t, files.codex), snippets: [configs.codex(url)] },
      ],
    }),
  },
  {
    id: "codex-cloud",
    key: "codexCloud",
    group: "chatgpt",
    effort: "steps",
    name: () => "Codex cloud",
    initials: "Cx",
    color: "var(--text-primary)",
    ink: "var(--surface-paper)",
    guide: (url, t) => ({
      steps: [
        tokenStep(t, "Codex cloud"),
        {
          title: t("connect.codexCloud.step2"),
          text: rich(t("connect.codexCloud.step2Text"), { variable: TOKEN_VARIABLE, host: hostOf(url) }),
          uses: (token) => [{ value: TOKEN_VARIABLE }, { value: token, primary: true }],
        },
        agentsStep(t, url, true),
      ],
      check: "token",
      note: tokenNote(t),
    }),
  },

  // ---- Gemini ----
  {
    id: "gemini",
    matches: /gemini|google|antigravity/i,
    key: "gemini",
    group: "gemini",
    effort: "command",
    name: () => "Gemini CLI · Antigravity",
    short: (t) => t("connect.gemini.agent"),
    initials: "Ge",
    color: "var(--ai-gemini)",
    ink: "var(--brand-ink)",
    guide: (url, t) => ({
      steps: [
        delegateStep(t, t("connect.gemini.agent"), t("connect.gemini.delegate", { url, command: commands.gemini(url), file: files.antigravity })),
        { title: t("connect.signIn"), text: rich(t("connect.gemini.signIn"), { cmd: commands.geminiLogin }) },
        onboardStep(t),
      ],
      check: "new",
      manual: [
        { label: t("connect.orCommand"), snippets: [commands.gemini(url)], after: rich(t("connect.gemini.then"), { cmd: commands.geminiLogin }) },
        { label: rich(t("connect.gemini.file"), { path: files.antigravity }), snippets: [configs.antigravity(url)] },
      ],
      note: { lines: [t("connect.gemini.note")] },
    }),
  },
  {
    id: "antigravity-cloud",
    key: "antigravityCloud",
    group: "gemini",
    effort: "steps",
    name: (t) => t("connect.antigravityCloud.name"),
    short: () => "Antigravity",
    initials: "Ge",
    color: "var(--ai-gemini)",
    ink: "var(--brand-ink)",
    guide: (url, t) => ({
      steps: [
        tokenStep(t, "Antigravity"),
        {
          title: t("connect.antigravityCloud.step2"),
          text: rich(t("connect.antigravityCloud.step2Text"), { host: hostOf(url) }),
          uses: (token) => [{ value: hostOf(url) }, { value: token, primary: true }],
        },
        agentsStep(t, url, false),
      ],
      check: "token",
      note: tokenNote(t),
    }),
  },

  // ---- GitHub Copilot ----
  {
    id: "vscode",
    matches: /vs ?code|visual studio/i,
    key: "vscode",
    group: "copilot",
    effort: "click",
    name: () => "VS Code",
    initials: "VS",
    color: "var(--accent)",
    ink: "var(--on-accent)",
    guide: (url, t) => ({
      steps: [
        openStep(t, "VS Code", "Install", t("connect.addTo", { app: "VS Code" }), links.vscode(url)),
        allowStep(t, "VS Code"),
        onboardStep(t),
      ],
      check: "new",
      manual: [{ label: t("connect.address"), snippets: [url] }],
      note: { lines: [t("connect.vscode.note")] },
    }),
  },
  {
    id: "copilot-cli",
    matches: /copilot/i,
    key: "copilotCli",
    group: "copilot",
    effort: "command",
    name: () => "Copilot CLI",
    initials: "Co",
    color: "var(--accent)",
    ink: "var(--on-accent)",
    guide: (url, t) => ({
      steps: [
        delegateStep(t, "Copilot CLI", t("connect.copilotCli.delegate", { url, command: commands.copilot(url) })),
        { title: t("connect.signIn"), text: t("connect.browserSignIn", { app: "Copilot CLI", example: "Copilot CLI" }) },
        onboardStep(t),
      ],
      check: "new",
      manual: [
        { label: t("connect.orCommand"), snippets: [commands.copilot(url)] },
        { label: orFile(t, files.copilot), snippets: [configs.copilot(url)] },
      ],
      note: { lines: [t("connect.vscode.note")] },
    }),
  },
  {
    id: "copilot-cloud",
    key: "copilotCloud",
    group: "copilot",
    effort: "steps",
    name: () => "Copilot cloud agent",
    short: () => "Copilot",
    initials: "Co",
    color: "var(--accent)",
    ink: "var(--on-accent)",
    guide: (url, t) => ({
      steps: [
        tokenStep(t, "Copilot cloud agent"),
        {
          title: t("connect.copilotCloud.step2"),
          text: rich(t("connect.copilotCloud.step2Text"), { secret: COPILOT_SECRET }),
          uses: (token) => [{ value: COPILOT_SECRET }, { value: token, primary: true }],
        },
        { title: t("connect.copilotCloud.step3"), text: t("connect.copilotCloud.step3Text"), copy: [{ value: configs.copilotCloud(url) }] },
        agentsStep(t, url, true),
      ],
      check: "token",
      note: tokenNote(t),
    }),
  },

  // ---- other apps ----
  {
    id: "cursor",
    matches: /cursor/i,
    key: "cursor",
    group: "other",
    effort: "click",
    name: () => "Cursor · Grok Build",
    short: (t) => t("connect.cursor.editor"),
    initials: "Cu",
    color: "var(--text-tertiary)",
    ink: "var(--surface-paper)",
    guide: (url, t) => ({
      steps: [
        openStep(t, t("connect.cursor.editor"), "Install", t("connect.cursor.action"), links.cursor(url)),
        allowStep(t, "Cursor"),
        onboardStep(t),
      ],
      check: "new",
      manual: [
        { label: t("connect.cursor.grok"), snippets: [commands.grok(url)] },
        { label: orFile(t, files.cursor), snippets: [configs.generic(url)] },
      ],
      note: { lines: [t("connect.cursor.note")] },
    }),
  },
  {
    id: "lmstudio",
    matches: /lm ?studio/i,
    key: "lmstudio",
    group: "other",
    effort: "click",
    name: () => "LM Studio",
    initials: "LM",
    color: "var(--text-secondary)",
    ink: "var(--surface-paper)",
    guide: (url, t) => ({
      steps: [
        openStep(t, "LM Studio", "Install", t("connect.addTo", { app: "LM Studio" }), links.lmstudio(url)),
        allowStep(t, "LM Studio"),
        onboardStep(t),
      ],
      check: "new",
      manual: [{ label: orFile(t, files.lmstudio), snippets: [configs.generic(url)] }],
      note: { lines: [t("connect.lmstudio.note")] },
    }),
  },
  {
    id: "cloud",
    key: "cloud",
    group: "other",
    effort: "steps",
    name: (t) => t("connect.cloud.name"),
    short: (t) => t("connect.cloud.agent"),
    initials: "~$",
    color: "var(--surface-sunken)",
    ink: "var(--text-secondary)",
    guide: (url, t) => ({
      steps: [
        tokenStep(t, t("connect.cloud.tokenName"), t("connect.cloud.tokenText")),
        {
          title: t("connect.cloud.step2"),
          text: rich(t("connect.cloud.step2Text"), { host: hostOf(url), variable: TOKEN_VARIABLE }),
          uses: (token) => [{ value: TOKEN_VARIABLE }, { value: token, primary: true }],
        },
        agentsStep(t, url, true, rich(t("connect.cloud.agentsText"), { header: "Authorization: Bearer" })),
      ],
      check: "token",
      note: tokenNote(t),
    }),
  },
  {
    id: "other",
    key: "other",
    group: "other",
    effort: "steps",
    name: (t) => t("connect.other.name"),
    short: (t) => t("connect.other.app"),
    initials: "+",
    color: "var(--surface-sunken)",
    ink: "var(--text-secondary)",
    guide: (url, t) => ({
      steps: [
        { title: t("connect.other.step1"), text: t("connect.other.step1Text"), copy: [{ value: url, primary: true }] },
        { title: t("connect.allowStep"), text: t("connect.other.step2Text") },
        onboardStep(t),
      ],
      check: "new",
      manual: [
        { label: t("connect.other.json"), snippets: [configs.generic(url)] },
        { label: t("connect.other.devin"), snippets: [commands.devin(url)] },
        { label: rich(t("connect.other.zed"), { path: files.zed }), snippets: [configs.zed(url)] },
      ],
      note: { lines: [t("connect.other.noteOauth")] },
    }),
  },
];

export const DEFAULT_CLIENT: ClientId = "claude";

export function isClientId(value: string): value is ClientId {
  return CLIENTS.some((client) => client.id === value);
}

export function clientById(id: ClientId): Client {
  return CLIENTS.find((client) => client.id === id) ?? CLIENTS[0]!;
}

/** The app behind a connection, from its names; null when they don't tell. */
export function clientOf(...names: Array<string | null | undefined>): Client | null {
  const text = names.filter(Boolean).join(" ");
  return CLIENTS.find((client) => client.matches?.test(text)) ?? null;
}

/** The apps of a group: the guide's tabs. */
export const appsOf = (group: ClientGroup): readonly Client[] => CLIENTS.filter((client) => client.group === group);

/** The apps of the same assistant: connecting one can show up as another. "Other apps" have nothing in common. */
export const placesOf = (client: Client): readonly Client[] => (client.group === "other" ? [] : appsOf(client.group));

/** Where an app runs, in a word or two. */
export const clientSubtitle = (client: Client, t: Translate) => t(`connect.${client.key}.sub`);

/** One sentence under the name in the instructions. */
export const clientDescription = (client: Client, t: Translate) => t(`connect.${client.key}.desc`);
