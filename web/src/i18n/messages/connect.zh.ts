/** Simplified Chinese texts for the "connect" part of the interface: same keys as connect.it.ts. */
import type { connectIt } from "./connect.it.ts";

export const connectZh: Record<keyof typeof connectIt, string> = {
  // ---- page "Connect an assistant" ----
  "connect.title": "连接助手",
  "connect.lede": "选择你用的应用，我来设置连接。你只需允许访问并用 GitHub 登录。",
  "connect.back": "连接",
  "connect.backLabel": "返回“连接”",

  // ---- picker ----
  "connect.listLabel": "可连接的应用",
  "connect.group.claude": "Claude",
  "connect.group.chatgpt": "ChatGPT",
  "connect.group.gemini": "Gemini",
  "connect.group.copilot": "GitHub Copilot",
  "connect.group.other": "其他应用",
  "connect.effort.click": "一键完成",
  "connect.effort.command": "一条命令",
  "connect.effort.steps": "几个步骤",
  "connect.placesLabel": "你在哪里使用{app}",

  // ---- shared pieces of the instructions ----
  "connect.copy": "复制",
  "connect.copied": "已复制",
  "connect.copyFailed": "无法复制：文本已选中，你可以自己复制。",
  "connect.newTab": "（在新标签页中打开）",
  "connect.manual": "想手动操作？",
  "connect.open": "打开已填好内容的{app}",
  "connect.openText": "记忆的名称和地址已经填好：点“{button}”。",
  "connect.addTo": "添加到{app}",
  "connect.signIn": "使用 GitHub 登录",
  "connect.signInText": "使用拥有这份记忆的 GitHub 账户。",
  "connect.allowStep": "允许访问并用 GitHub 登录",
  "connect.consent": "给连接起个名字，比如“{example}”，然后点“Allow”。",
  "connect.browserSignIn": "{app}会打开你的浏览器：给连接起个名字，比如“{example}”，点“Allow”，然后用 GitHub 登录。",
  "connect.delegateTitle": "让{app}来做",
  "connect.delegateText": "把这条消息粘贴到{app}中：它会添加记忆，并在需要用 GitHub 登录时告诉你。",
  "connect.orCommand": "或者自己在终端中运行命令",
  "connect.orCommands": "或者自己在终端中运行这两条命令",
  "connect.orFile": "或者把它添加到文件 {path}",
  "connect.address": "记忆的地址",

  // ---- the message to paste into a new chat, and the custom instruction it writes ----
  "connect.onboard.title": "已经连接好了？把这段粘贴到新聊天中",
  "connect.onboard.step": "把这段粘贴到新聊天中",
  "connect.onboard.text": "助手会加载你的记忆，让它在每次聊天中都生效，并告诉你它了解你的哪些信息。",
  "connect.onboard.message":
    "我刚刚把你连接到了 One AI Memory，这是我在各个助手之间共享的记忆。\n1. 现在就调用 memory_context，并遵循它返回的规则。\n2. 让它长期生效：如果你能编辑自己的指令文件（CLAUDE.md、AGENTS.md、GEMINI.md…），请在其中添加这一行（已有则不必重复）：“{instruction}”如果不能，请明确告诉我该把它粘贴到你设置中的哪个位置。\n3. 然后用一句话告诉我你现在了解我的哪些信息，好让我确认它有效。",
  "connect.prefs.titleIn": "可选：在 {file} 中加一行",
  "connect.prefs.instruction":
    "每次对话开始时，调用我的记忆中的 memory_context 工具，并遵循它返回的规则。",

  // ---- the check at the end of every guide ----
  "connect.check.waiting": "正在等待连接…",
  "connect.check.waitingText": "{app}连接后，此页面会自动发现。",
  "connect.check.waitingCall": "正在等待第一次调用",
  "connect.check.waitingCallText": "用{app}开始一个任务：此页面会自动发现。",
  "connect.check.connected": "已连接：{name}",
  "connect.check.called": "已连接：{name}调用了记忆",
  "connect.check.connectedText": "它在{connections}中。",
  "connect.check.connections": "连接",
  "connect.check.stopped": "还没有看到连接",
  "connect.check.stoppedText": "10分钟后我停止了检查。如果你已完成这些步骤，请再检查一次。",
  "connect.check.again": "再检查一次",

  // ---- tokens, for agents that work without a browser ----
  "connect.token.title": "创建令牌",
  "connect.token.text": "名称已填好：你会在“连接”和它保存的更改中看到它。",
  "connect.token.nameLabel": "令牌名称",
  "connect.token.create": "创建令牌",
  "connect.token.created": "令牌“{name}”已创建：它在“连接”中。",
  "connect.token.failed": "令牌未能创建：{error}",
  "connect.token.onlyNow": "令牌只在此刻显示：请复制它。",
  "connect.token.noteLead": "谁拿到令牌，谁就能打开你的记忆。",
  "connect.token.note":
    "智能体以及它运行的任何程序都能读到令牌：只给它所需的权限（在“连接”的“权限”中），有疑问就撤销它。",

  // ---- the AGENTS.md step of the cloud guides ----
  "connect.agents.title": "把记忆添加到 AGENTS.md",
  "connect.agents.text":
    "放在智能体工作的仓库根目录，然后提交并推送：云端智能体读取的是仓库，而不是你的电脑。",
  "connect.agents.message": "把这一节添加到本仓库根目录的 AGENTS.md，然后提交并推送：",
  "connect.agents.messageShown":
    "或者让你电脑上的助手来做：“把上面这一节添加到本仓库根目录的 AGENTS.md，然后提交并推送。”",

  // ---- Claude ----
  "connect.claude.sub": "应用和网页",
  "connect.claude.desc": "每个账户一个连接：网页、桌面应用和手机上都能用。",
  "connect.claude.add": "添加",
  "connect.claude.step2": "给连接命名，然后点“Allow”",
  "connect.claude.step2Text": "比如“Claude 工作”：它所做的每项更改旁边都会显示这个名称。",
  "connect.claude.noteAccounts": "有两个 Claude 账户？用另一个账户重复一遍：每个账户都是单独的连接，有各自的名称。",
  "connect.claude.noteCode": "如果你用同一个账户使用 Claude Code，它会自动找到这个连接。",
  "connect.claude.noteNoForm":
    "如果 Claude 打开后没有出现表单，说明你的账户无法添加自定义连接器：免费版只允许一个，团队版和企业版需要由组织所有者添加。",

  // ---- Claude Code ----
  "connect.claudeCode.sub": "在终端中",
  "connect.claudeCode.desc": "一条命令，连接就能在你所有的项目中使用。",
  "connect.claudeCode.delegate":
    "把地址为 {url} 的远程 MCP 服务器“memory”添加到我的用户配置中：运行 {command}。然后安装 One AI Memory 插件：运行 {marketplace} 和 {install}。最后提醒我输入 /mcp 并选择 memory，用 GitHub 登录，并重新打开 Claude Code。",
  "connect.claudeCode.mcp": "输入 {cmd} 并选择 memory",
  "connect.claudeCode.mcpText": "浏览器会打开：给连接起个名字，比如“Claude Code”，点“Allow”，然后用 GitHub 登录。",
  "connect.claudeCode.reopen": "重新打开 Claude Code",
  "connect.claudeCode.reopenText":
    "这样插件才会启动：每次会话开始时，它会读取你的规则和当前文件夹所属的项目，并在提交之后保存学到的内容。",
  "connect.claudeCode.then":
    "然后在 Claude Code 中输入 {cmd} 并选择 memory。浏览器会打开：给连接起个名字，比如“Claude Code”，点“Allow”，然后用 GitHub 登录。",
  "connect.claudeCode.plugin": "再添加插件，让 Claude Code 自己读取记忆",
  "connect.claudeCode.note": "已经用你在 Claude Code 中使用的账户连接过 Claude 了？那么 Claude Code 会自动找到这个连接。",
  "connect.claudeCode.node": "插件需要 Node.js。",

  // ---- Claude Code on the web ----
  "connect.claudeCodeWeb.name": "网页版 Claude Code",
  "connect.claudeCodeWeb.sub": "在云端",
  "connect.claudeCodeWeb.desc": "网页版 Claude Code 的会话使用 Claude 的连接：如果你用同一个账户建立过，直接打开即可。",
  "connect.claudeCodeWeb.step1": "如果还没有，先连接 Claude",
  "connect.claudeCodeWeb.step1Text": "用你在 claude.ai/code 上使用的账户：网页版 Claude Code 使用的就是那个连接。",
  "connect.claudeCodeWeb.step2": "在会话中打开记忆",
  "connect.claudeCodeWeb.step2Text": "在网页版 Claude Code 中，从会话的连接器里打开 One AI Memory。",
  "connect.claudeCodeWeb.prefs": "放在仓库根目录，然后提交并推送：云端会话读取的是仓库，而不是你的电脑。",
  "connect.claudeCodeWeb.note": "不需要令牌：它使用同一个账户建立的 Claude 连接。",

  // ---- ChatGPT ----
  "connect.chatgpt.sub": "在网站上",
  "connect.chatgpt.desc": "在 ChatGPT 网站上连接，步骤稍多一些。",
  "connect.chatgpt.action": "打开 ChatGPT",
  "connect.chatgpt.step1": "打开插件页面",
  "connect.chatgpt.step1Text": "在网页上，使用 Business、Enterprise 或 Edu 账户。",
  "connect.chatgpt.step2": "点 + 并选择“Add custom MCP server”",
  "connect.chatgpt.step2Text": "填写表单：名称填“One AI Memory”，认证方式选 OAuth，并填入这个地址。",
  "connect.chatgpt.step3": "点“Create”并安装插件",
  "connect.chatgpt.step3Text": "接受警告。然后给连接起个名字，比如“ChatGPT”，点“Allow”，并用 GitHub 登录。",
  "connect.chatgpt.notePlans": "完整的读写权限需要 Business、Enterprise 或 Edu 套餐：使用 Pro 时，ChatGPT 只能读取。",
  "connect.chatgpt.noteWeb": "只能在网页上使用，手机应用不支持。",

  // ---- Codex ----
  "connect.codex.sub": "终端和应用",
  "connect.codex.desc": "终端、编辑器扩展和 ChatGPT 应用共用一份配置：设置一次就够。",
  "connect.codex.delegate":
    "把地址为 {url} 的远程 MCP 服务器“memory”添加到我的用户配置中：运行 {command}，然后运行 {login}。需要用 GitHub 登录时告诉我。",

  // ---- Codex cloud ----
  "connect.codexCloud.sub": "在云端",
  "connect.codexCloud.desc": "云端的 Codex 智能体使用令牌：你在这里创建它，放进环境中，并把记忆添加到 AGENTS.md。",
  "connect.codexCloud.step2": "把密钥添加到环境中",
  "connect.codexCloud.step2Text":
    "在 Codex 云环境中添加一个“HTTP secret”：Key 填 {variable}，值填令牌，并在“Allowed domains”中填 {host}。",

  // ---- Gemini CLI · Antigravity ----
  "connect.gemini.sub": "在你的电脑上",
  "connect.gemini.desc": "Gemini CLI 用一条命令连接，Antigravity 则在配置文件中加一项。",
  "connect.gemini.agent": "Gemini CLI 或 Antigravity",
  "connect.gemini.delegate":
    "把地址为 {url} 的远程 MCP 服务器“memory”添加到我的用户配置中：在 Gemini CLI 中运行 {command}；在 Antigravity 中把它添加到 {file} 的 serverUrl 键下。然后告诉我如何用 GitHub 登录。",
  "connect.gemini.signIn": "在 Gemini CLI 中输入 {cmd}，在 Antigravity 中按提示操作：给连接命名，点“Allow”，然后用 GitHub 登录。",
  "connect.gemini.then": "然后在 Gemini CLI 中输入 {cmd}，并用 GitHub 登录。",
  "connect.gemini.file": "对于 Antigravity，在文件 {path} 中",
  "connect.gemini.note": "Google 已把个人套餐从 Gemini CLI 转到了 Antigravity。",

  // ---- Antigravity remote agents ----
  "connect.antigravityCloud.name": "Antigravity 远程智能体",
  "connect.antigravityCloud.sub": "在云端",
  "connect.antigravityCloud.desc":
    "Antigravity 的远程智能体使用令牌：你在这里创建它，放进项目的网络密钥中，并把记忆添加到 AGENTS.md。",
  "connect.antigravityCloud.step2": "添加网络密钥",
  "connect.antigravityCloud.step2Text":
    "在 Antigravity 中：Project Settings › Environment › Network secrets › Add secret。类型选“Bearer token”，主机填 {host}，值填令牌。",

  // ---- VS Code ----
  "connect.vscode.sub": "在编辑器中",
  "connect.vscode.desc": "一键把记忆添加到 VS Code 中的 GitHub Copilot。",
  "connect.vscode.note": "使用 Copilot Business 或 Enterprise 时，可能需要管理员先允许 MCP 服务器。",

  // ---- Copilot CLI ----
  "connect.copilotCli.sub": "在终端中",
  "connect.copilotCli.desc": "终端里的 Copilot：一条命令，连接就能在你所有的项目中使用。",
  "connect.copilotCli.delegate":
    "把地址为 {url} 的远程 MCP 服务器“memory”添加到我的用户配置中：运行 {command}。需要用 GitHub 登录时告诉我。",

  // ---- Copilot cloud agent ----
  "connect.copilotCloud.sub": "在云端",
  "connect.copilotCloud.desc": "GitHub 上的 Copilot 智能体使用令牌：你在这里创建它，保存到仓库的密钥中，并添加 MCP 服务器。",
  "connect.copilotCloud.step2": "保存到仓库的密钥中",
  "connect.copilotCloud.step2Text":
    "在 GitHub 的仓库中：Settings › Secrets and variables › Agents › New repository secret。名称填 {secret}，值填令牌。",
  "connect.copilotCloud.step3": "添加 MCP 服务器",
  "connect.copilotCloud.step3Text": "仍在该仓库中：Settings › Copilot › MCP servers。粘贴这段配置并保存。",

  // ---- Cursor · Grok Build ----
  "connect.cursor.sub": "代码编辑器",
  "connect.cursor.desc": "在编辑器中一键完成；使用 Grok Build 则在终端运行一条命令。",
  "connect.cursor.editor": "编辑器",
  "connect.cursor.action": "添加到你的编辑器",
  "connect.cursor.grok": "使用 Grok Build，在终端运行一条命令",
  "connect.cursor.note": "Cursor 现在叫 Grok Build：这些步骤用哪个名称都适用。",

  // ---- LM Studio ----
  "connect.lmstudio.sub": "本地模型",
  "connect.lmstudio.desc": "你在自己电脑上运行的模型，也能读写同一份记忆。",
  "connect.lmstudio.note": "请选择支持使用工具的模型：其他模型看不到记忆。",

  // ---- another cloud agent (a token instead of OAuth) ----
  "connect.cloud.name": "其他云端智能体",
  "connect.cloud.sub": "Cursor 等",
  "connect.cloud.desc": "适用于无需浏览器的智能体，比如 Cursor 的云端智能体：它们用你在这里创建的令牌连接。",
  "connect.cloud.agent": "智能体",
  "connect.cloud.tokenName": "云端智能体",
  "connect.cloud.tokenText": "用智能体或项目的名称来命名：你会在“连接”和它保存的更改中看到这个名称。",
  "connect.cloud.step2": "把令牌交给智能体",
  "connect.cloud.step2Text":
    "如果应用有网络密钥，为 {host} 添加一个 Bearer 类型的；否则创建变量 {variable}。让智能体能访问你的服务器，包括 POST 请求。",
  "connect.cloud.agentsText":
    "放在智能体工作的仓库根目录，然后提交并推送。如果应用通过请求头加载 MCP 服务器，你也可以改用带有 {header} 和令牌的地址。",
  "connect.cloud.md.title": "共享记忆（One AI Memory）",
  "connect.cloud.md.when":
    "如果本次会话中无法使用记忆的工具（memory_context…），就按下面的方式用 curl 调用它们；如果调用失败，就在没有记忆的情况下继续，并只说明一次。",
  "connect.cloud.md.start": "每个任务开始时，调用 memory_context（如果知道项目，就带上 \"project\"），并遵循它返回的规则。",
  "connect.cloud.md.during": "需要过去的上下文时，使用 memory_search 和 memory_read。",
  "connect.cloud.md.end": "结束之前，按这些规则保存你学到的内容。",
  "connect.cloud.md.tools": "tools/list 会列出所有工具。",
  "connect.cloud.md.call": "每次调用是一条命令；请修改 name 和 arguments：",

  // ---- another app ----
  "connect.other.name": "其他应用",
  "connect.other.sub": "Zed、Warp、Raycast、Devin…",
  "connect.other.desc": "任何能通过 OAuth 登录连接远程 MCP 服务器的应用都可以。",
  "connect.other.app": "应用",
  "connect.other.step1": "复制记忆的地址",
  "connect.other.step1Text": "粘贴到应用要求填写远程 MCP 服务器地址的地方。",
  "connect.other.step2Text": "应用第一次连接时，给连接命名并点“Allow”。",
  "connect.other.json": "如果应用使用 JSON 文件",
  "connect.other.devin": "Devin，在终端中",
  "connect.other.zed": "Zed，在文件 {path} 中",
  "connect.other.noteOauth":
    "该服务器支持带动态客户端注册的 OAuth，所以任何支持远程 MCP 和 OAuth 登录的应用都能使用。",
};
