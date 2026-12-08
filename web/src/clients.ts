/**
 * The apps that can use the memory, and how to connect each one ("Connect an assistant"
 * and the setup wizard's last step). Every guide is built from the MCP URL and the
 * interface language: texts come from the t() it receives, so call it again after a
 * language change (components get t from useT(), which re-renders them).
 *
 * The server is called "memory" in the apps' configurations, in every language, and the
 * assistants' messages refer to it by that name. Claude's link names it "One AI Memory"
 * instead, so the custom instruction (connect.prefs.instruction) names no server: it asks
 * for the memory's memory_context tool.
 */

import type { t as translate } from "./i18n/index.ts";

export type Translate = typeof translate;

/** The server's name in every app's configuration. */
export const SERVER_NAME = "memory";

export type ClientId = "claude" | "cursor" | "vscode" | "lmstudio" | "claude-code" | "codex" | "gemini" | "chatgpt" | "cloud" | "other";

/** The client's segment in the dictionary keys (connect.<key>.sub, connect.<key>.desc). */
type ClientKey = "claude" | "cursor" | "vscode" | "lmstudio" | "claudeCode" | "codex" | "gemini" | "chatgpt" | "cloud" | "other";

export type ClientGroup = "click" | "command" | "steps";

/** The groups in the picker, in order. */
export const GROUPS: readonly ClientGroup[] = ["click", "command", "steps"];

/** A text whose {placeholders} listed in `code` are shown as inline code. */
export interface Rich {
  text: string;
  code: Record<string, string>;
}

export type Text = string | Rich;

export interface Step {
  title: Text;
  text?: Text;
  /** A web page to open (new tab). */
  link?: { label: string; href: string };
  /** A value to copy, shown under the step. */
  copy?: string;
}

/** One piece of a client's instructions, rendered in order. */
export type Block =
  /** The primary action: a link that opens the app with everything filled in. */
  | { type: "action"; title: string; text: string; label: string; href: string }
  /** A text to paste somewhere (a message for the assistant, the address), with a primary copy button. */
  | { type: "paste"; title: string; text: string; value: string; mono: boolean }
  | { type: "steps"; steps: Step[] }
  /** Commands or a configuration file: a label, one copyable block per snippet, an optional line after. */
  | { type: "code"; label: Text; snippets: string[]; after?: Text }
  | { type: "note"; lead?: Text; lines: Text[] }
  /** The bare MCP address, for those who prefer to do it by hand. */
  | { type: "address"; label: string; url: string }
  /** Creates a token for a cloud agent (POST /api/connections/tokens) and shows it once. */
  | { type: "token" };

export interface Client {
  /** Also the URL hash that selects it (#claude, #codex…). */
  id: ClientId;
  key: ClientKey;
  group: ClientGroup;
  name: (t: Translate) => string;
  initials: string;
  /** Avatar background and initials color (CSS values from tokens.css). */
  color: string;
  ink: string;
  guide: (url: string, t: Translate) => Block[];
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

const configs = {
  /** The common shape: Cursor, LM Studio and most apps. */
  generic: (url: string) => json({ mcpServers: { [SERVER_NAME]: { url } } }),
  copilot: (url: string) => json({ mcpServers: { [SERVER_NAME]: { type: "http", url } } }),
  codex: (url: string) => `[mcp_servers.${SERVER_NAME}]\nurl = ${JSON.stringify(url)}`,
  antigravity: (url: string) => json({ mcpServers: { [SERVER_NAME]: { serverUrl: url } } }),
  zed: (url: string) => `"context_servers": ${json({ [SERVER_NAME]: { url } })}`,
};

const orFile = (t: Translate, path: string) => rich(t("connect.orFile"), { path });

/** The last step of the one-click apps and ChatGPT: consent page, then GitHub. */
const signInStep = (t: Translate, example: string): Step => ({ title: t("connect.allowStep"), text: t("connect.consent", { example }) });

/** Where a cloud agent keeps its token (the AGENTS.md block reads it from there). */
export const TOKEN_VARIABLE = "ONE_AI_MEMORY_TOKEN";

/** The server's host, for "allow internet access to …". */
function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/**
 * The block a cloud agent reads in AGENTS.md: when to call which tool, and one curl
 * template. Stateless MCP takes a single tools/call with no handshake, as long as
 * Accept lists both types; the body is a quoted heredoc, so quotes and $ in a note
 * need no escaping.
 */
export function agentsMd(url: string, t: Translate): string {
  const call = { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "memory_context", arguments: {} } };
  return [
    `## ${t("connect.cloud.md.title")}`,
    "",
    t("connect.cloud.md.when", { variable: TOKEN_VARIABLE }),
    `- ${t("connect.cloud.md.start")}`,
    `- ${t("connect.cloud.md.during")}`,
    `- ${t("connect.cloud.md.end")}`,
    `- ${t("connect.cloud.md.tools")}`,
    "",
    t("connect.cloud.md.call"),
    "",
    `curl -sS ${url} \\`,
    `  -H "Authorization: Bearer $${TOKEN_VARIABLE}" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -H "Accept: application/json, text/event-stream" \\`,
    "  --data-binary @- <<'JSON'",
    JSON.stringify(call),
    "JSON",
  ].join("\n");
}

// ---- the clients ----------------------------------------------------------------------------

export const CLIENTS: readonly Client[] = [
  {
    id: "claude",
    key: "claude",
    group: "click",
    name: () => "Claude",
    initials: "Cl",
    color: "var(--ai-claude)",
    ink: "var(--brand-ink)",
    guide: (url, t) => [
      { type: "action", title: t("connect.readyIn3"), text: t("connect.claude.actionText"), label: t("connect.addTo", { app: "Claude" }), href: links.claude(url) },
      {
        type: "steps",
        steps: [
          { title: t("connect.claude.step1"), text: t("connect.prefilledStep") },
          { title: t("connect.claude.step2"), text: t("connect.claude.step2Text") },
          { title: t("connect.signIn"), text: t("connect.claude.step3Text") },
        ],
      },
      { type: "note", lead: t("connect.claude.noteAccounts"), lines: [t("connect.claude.noteCode"), t("connect.claude.noteNoForm")] },
      { type: "address", label: t("connect.manual"), url },
    ],
  },
  {
    id: "cursor",
    key: "cursor",
    group: "click",
    name: () => "Cursor · Grok Build",
    initials: "Cu",
    color: "var(--text-tertiary)",
    ink: "var(--surface-paper)",
    guide: (url, t) => [
      { type: "action", title: t("connect.readyIn2"), text: t("connect.cursor.actionText"), label: t("connect.cursor.action"), href: links.cursor(url) },
      { type: "steps", steps: [{ title: t("connect.cursor.step1"), text: t("connect.cursor.step1Text") }, signInStep(t, "Cursor")] },
      {
        type: "paste",
        title: t("connect.delegateTitle", { app: "Grok Build" }),
        text: t("connect.delegateText", { app: "Grok Build" }),
        value: t("connect.cursor.delegate", { url, command: commands.grok(url) }),
        mono: false,
      },
      { type: "code", label: t("connect.orCommand"), snippets: [commands.grok(url)] },
      { type: "code", label: orFile(t, files.cursor), snippets: [configs.generic(url)] },
      { type: "note", lines: [t("connect.cursor.note")] },
      { type: "address", label: t("connect.manual"), url },
    ],
  },
  {
    id: "vscode",
    key: "vscode",
    group: "click",
    name: () => "VS Code",
    initials: "VS",
    color: "var(--accent)",
    ink: "var(--on-accent)",
    guide: (url, t) => [
      {
        type: "action",
        title: t("connect.readyIn2"),
        text: t("connect.prefilled", { app: "VS Code" }),
        label: t("connect.addTo", { app: "VS Code" }),
        href: links.vscode(url),
      },
      { type: "steps", steps: [{ title: t("connect.vscode.step1"), text: t("connect.prefilledStep") }, signInStep(t, "VS Code")] },
      { type: "code", label: t("connect.vscode.cli"), snippets: [commands.copilot(url)] },
      { type: "code", label: orFile(t, files.copilot), snippets: [configs.copilot(url)] },
      { type: "note", lines: [t("connect.vscode.note")] },
      { type: "address", label: t("connect.manual"), url },
    ],
  },
  {
    id: "lmstudio",
    key: "lmstudio",
    group: "click",
    name: () => "LM Studio",
    initials: "LM",
    color: "var(--text-secondary)",
    ink: "var(--surface-paper)",
    guide: (url, t) => [
      {
        type: "action",
        title: t("connect.readyIn2"),
        text: t("connect.prefilled", { app: "LM Studio" }),
        label: t("connect.addTo", { app: "LM Studio" }),
        href: links.lmstudio(url),
      },
      { type: "steps", steps: [{ title: t("connect.lmstudio.step1"), text: t("connect.prefilledStep") }, signInStep(t, "LM Studio")] },
      { type: "code", label: orFile(t, files.lmstudio), snippets: [configs.generic(url)] },
      { type: "note", lines: [t("connect.lmstudio.note")] },
      { type: "address", label: t("connect.manual"), url },
    ],
  },
  {
    id: "claude-code",
    key: "claudeCode",
    group: "command",
    name: () => "Claude Code",
    initials: "</>",
    color: "var(--ai-code)",
    ink: "var(--brand-ink)",
    guide: (url, t) => [
      {
        type: "paste",
        title: t("connect.delegateTitle", { app: "Claude Code" }),
        text: t("connect.delegateText", { app: "Claude Code" }),
        value: t("connect.claudeCode.delegate", {
          url,
          command: commands.claudeCode(url),
          marketplace: commands.claudeCodeMarketplace,
          install: commands.claudeCodePlugin,
        }),
        mono: false,
      },
      {
        type: "code",
        label: t("connect.orCommand"),
        snippets: [commands.claudeCode(url)],
        after: rich(t("connect.claudeCode.then"), { cmd: commands.claudeCodeLogin }),
      },
      { type: "note", lines: [t("connect.claudeCode.note")] },
      {
        type: "code",
        label: t("connect.claudeCode.plugin"),
        snippets: [commands.claudeCodeMarketplace, commands.claudeCodePlugin],
        after: t("connect.claudeCode.pluginAfter"),
      },
    ],
  },
  {
    id: "codex",
    key: "codex",
    group: "command",
    name: () => "Codex",
    initials: "Cx",
    color: "var(--text-primary)",
    ink: "var(--surface-paper)",
    guide: (url, t) => [
      {
        type: "paste",
        title: t("connect.delegateTitle", { app: "Codex" }),
        text: t("connect.delegateText", { app: "Codex" }),
        value: t("connect.codex.delegate", { url, command: commands.codex(url), login: commands.codexLogin }),
        mono: false,
      },
      { type: "code", label: t("connect.orCommands"), snippets: [commands.codex(url), commands.codexLogin] },
      { type: "code", label: orFile(t, files.codex), snippets: [configs.codex(url)] },
      { type: "note", lines: [t("connect.firstTime", { app: "Codex", example: "Codex" })] },
    ],
  },
  {
    id: "gemini",
    key: "gemini",
    group: "command",
    name: () => "Gemini CLI · Antigravity",
    initials: "Ge",
    color: "var(--ai-gemini)",
    ink: "var(--brand-ink)",
    guide: (url, t) => [
      {
        type: "paste",
        title: t("connect.delegateTitle", { app: t("connect.gemini.agent") }),
        text: t("connect.delegateText", { app: t("connect.gemini.agent") }),
        value: t("connect.gemini.delegate", { url, command: commands.gemini(url), file: files.antigravity }),
        mono: false,
      },
      {
        type: "code",
        label: t("connect.orCommand"),
        snippets: [commands.gemini(url)],
        after: rich(t("connect.gemini.then"), { cmd: commands.geminiLogin }),
      },
      { type: "code", label: rich(t("connect.gemini.file"), { path: files.antigravity }), snippets: [configs.antigravity(url)] },
      { type: "note", lines: [t("connect.gemini.note")] },
    ],
  },
  {
    id: "chatgpt",
    key: "chatgpt",
    group: "steps",
    name: () => "ChatGPT",
    initials: "GPT",
    color: "var(--ai-chatgpt)",
    ink: "var(--brand-ink)",
    guide: (url, t) => [
      { type: "action", title: t("connect.readyIn5"), text: t("connect.chatgpt.actionText"), label: t("connect.chatgpt.action"), href: links.chatgpt },
      {
        type: "steps",
        steps: [
          { title: t("connect.chatgpt.step1"), link: { label: "chatgpt.com/plugins", href: links.chatgpt } },
          { title: t("connect.chatgpt.step2") },
          { title: t("connect.chatgpt.step3"), text: t("connect.chatgpt.step3Text"), copy: url },
          { title: t("connect.chatgpt.step4"), text: t("connect.chatgpt.step4Text") },
          signInStep(t, "ChatGPT"),
        ],
      },
      { type: "note", lead: t("connect.chatgpt.notePlans"), lines: [t("connect.chatgpt.noteWeb")] },
    ],
  },
  {
    id: "cloud",
    key: "cloud",
    group: "steps",
    name: (t) => t("connect.cloud.name"),
    initials: "~$",
    color: "var(--surface-sunken)",
    ink: "var(--text-secondary)",
    guide: (url, t) => [
      { type: "token" },
      {
        type: "steps",
        steps: [
          { title: t("connect.cloud.step1"), text: rich(t("connect.cloud.step1Text"), { variable: TOKEN_VARIABLE }) },
          { title: t("connect.cloud.step2"), text: rich(t("connect.cloud.step2Text"), { host: hostOf(url) }) },
        ],
      },
      { type: "code", label: t("connect.cloud.agentsLabel"), snippets: [agentsMd(url, t)] },
      { type: "note", lead: t("connect.cloud.noteLead"), lines: [rich(t("connect.cloud.note"), { header: "Authorization: Bearer" })] },
    ],
  },
  {
    id: "other",
    key: "other",
    group: "steps",
    name: (t) => t("connect.other.name"),
    initials: "+",
    color: "var(--surface-sunken)",
    ink: "var(--text-secondary)",
    guide: (url, t) => [
      { type: "paste", title: t("connect.other.cardTitle"), text: t("connect.other.cardText"), value: url, mono: true },
      { type: "code", label: t("connect.other.json"), snippets: [configs.generic(url)] },
      { type: "code", label: t("connect.other.devin"), snippets: [commands.devin(url)] },
      { type: "code", label: rich(t("connect.other.zed"), { path: files.zed }), snippets: [configs.zed(url)] },
      { type: "note", lead: t("connect.other.noteFirst"), lines: [t("connect.other.noteOauth")] },
    ],
  },
];

export const DEFAULT_CLIENT: ClientId = "claude";

export function isClientId(value: string): value is ClientId {
  return CLIENTS.some((client) => client.id === value);
}

export function clientById(id: ClientId): Client {
  return CLIENTS.find((client) => client.id === id) ?? CLIENTS[0]!;
}

/** The short line under the name in the picker. */
export const clientSubtitle = (client: Client, t: Translate) => t(`connect.${client.key}.sub`);

/** One sentence under the name in the instructions. */
export const clientDescription = (client: Client, t: Translate) => t(`connect.${client.key}.desc`);
