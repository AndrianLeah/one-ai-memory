/** Korean texts for the "connect" part of the interface: same keys as connect.it.ts. */
import type { connectIt } from "./connect.it.ts";

export const connectKo: Record<keyof typeof connectIt, string> = {
  // ---- page "Connect an assistant" ----
  "connect.title": "어시스턴트 연결",
  "connect.lede": "사용하는 앱을 고르면 연결을 설정해 드려요. 남은 일은 접근을 허용하고 GitHub로 로그인하는 것뿐이에요.",
  "connect.back": "연결",
  "connect.backLabel": "연결로 돌아가기",

  // ---- picker ----
  "connect.listLabel": "연결할 앱",
  "connect.group.claude": "Claude",
  "connect.group.chatgpt": "ChatGPT",
  "connect.group.gemini": "Gemini",
  "connect.group.copilot": "GitHub Copilot",
  "connect.group.other": "기타 앱",
  "connect.effort.click": "클릭 한 번",
  "connect.effort.command": "명령어 하나",
  "connect.effort.steps": "몇 단계",
  "connect.placesLabel": "{app}을(를) 쓰는 곳",

  // ---- shared pieces of the instructions ----
  "connect.copy": "복사",
  "connect.copied": "복사됨",
  "connect.copyFailed": "복사하지 못했어요. 텍스트를 선택해 두었으니 직접 복사하세요.",
  "connect.newTab": "(새 탭에서 열림)",
  "connect.manual": "직접 하고 싶으세요?",
  "connect.open": "모든 내용이 채워진 {app} 열기",
  "connect.openText": "메모리의 이름과 주소가 이미 들어 있어요. “{button}”을(를) 누르세요.",
  "connect.addTo": "{app}에 추가",
  "connect.signIn": "GitHub로 로그인",
  "connect.signInText": "메모리를 소유한 GitHub 계정으로 로그인하세요.",
  "connect.allowStep": "접근을 허용하고 GitHub로 로그인",
  "connect.consent": "연결에 “{example}”처럼 이름을 붙이고 “Allow”를 누르세요.",
  "connect.browserSignIn": "{app}이(가) 브라우저를 열어요. 연결에 “{example}”처럼 이름을 붙이고 “Allow”를 누른 다음 GitHub로 로그인하세요.",
  "connect.delegateTitle": "{app}에 맡기기",
  "connect.delegateText": "이 메시지를 {app}에 붙여 넣으세요. 메모리를 추가하고, GitHub로 로그인할 때를 알려 줘요.",
  "connect.orCommand": "또는 터미널에서 직접 명령어를 실행하세요",
  "connect.orCommands": "또는 터미널에서 직접 명령어 두 개를 실행하세요",
  "connect.orFile": "또는 {path} 파일에 추가하세요",
  "connect.address": "메모리 주소",

  // ---- the message to paste into a new chat, and the custom instruction it writes ----
  "connect.onboard.title": "이미 연결했나요? 새 대화에 이걸 붙여 넣으세요",
  "connect.onboard.step": "새 대화에 이걸 붙여 넣으세요",
  "connect.onboard.text": "어시스턴트가 내 메모리를 불러오고, 모든 대화에서 계속 쓰도록 설정하고, 나에 대해 아는 내용을 알려 줘요.",
  "connect.onboard.message":
    "방금 너를 One AI Memory에 연결했어. 어시스턴트가 함께 쓰는 내 메모리야.\n1. 지금 memory_context를 호출하고, 돌려받은 규칙을 따라 줘.\n2. 항상 적용되게 해 줘. 너의 지침 파일(CLAUDE.md, AGENTS.md, GEMINI.md…)을 편집할 수 있다면, 이미 없을 때 이 줄을 추가해 줘. “{instruction}” 편집할 수 없다면 설정의 어디에 붙여 넣어야 하는지 정확히 알려 줘.\n3. 그다음 이제 나에 대해 아는 내용을 한 문장으로 말해 줘. 제대로 작동하는지 확인할 수 있게.",
  "connect.prefs.titleIn": "선택 사항: {file}에 한 줄 추가",
  "connect.prefs.instruction":
    "매 대화를 시작할 때 내 메모리의 memory_context 도구를 호출하고, 돌려받은 규칙을 따르세요.",

  // ---- the check at the end of every guide ----
  "connect.check.waiting": "연결을 기다리는 중…",
  "connect.check.waitingText": "{app}이(가) 연결되면 이 페이지가 알아서 알아차려요.",
  "connect.check.waitingCall": "첫 호출을 기다리는 중",
  "connect.check.waitingCallText": "{app}으로 작업을 시작하세요. 이 페이지가 알아서 알아차려요.",
  "connect.check.connected": "연결됨: {name}",
  "connect.check.called": "연결됨: {name}이(가) 메모리를 호출했어요",
  "connect.check.connectedText": "{connections}에 있어요.",
  "connect.check.connections": "연결",
  "connect.check.stopped": "아직 연결이 보이지 않아요",
  "connect.check.stoppedText": "10분이 지나 확인을 멈췄어요. 단계를 모두 마쳤다면 다시 확인하세요.",
  "connect.check.again": "다시 확인",

  // ---- tokens, for agents that work without a browser ----
  "connect.token.title": "토큰 만들기",
  "connect.token.text": "이름이 이미 채워져 있어요. 연결 화면과 저장되는 변경 기록에 이 이름이 보여요.",
  "connect.token.nameLabel": "토큰 이름",
  "connect.token.create": "토큰 만들기",
  "connect.token.created": "토큰 “{name}”을(를) 만들었어요. 연결 화면에 있어요.",
  "connect.token.failed": "토큰을 만들지 못했어요: {error}",
  "connect.token.onlyNow": "토큰은 지금만 볼 수 있어요. 복사해 두세요.",
  "connect.token.noteLead": "토큰을 읽는 사람은 누구나 내 메모리를 열 수 있어요.",
  "connect.token.note":
    "에이전트와 에이전트가 실행하는 모든 것이 토큰을 읽을 수 있어요. 필요한 접근 권한만 주고(연결 화면의 접근 권한), 의심스러우면 연결을 해제하세요.",

  // ---- the AGENTS.md step of the cloud guides ----
  "connect.agents.title": "AGENTS.md에 메모리 추가",
  "connect.agents.text":
    "에이전트가 작업하는 저장소의 루트에 추가한 다음 커밋하고 푸시하세요. 클라우드 에이전트는 내 컴퓨터가 아니라 저장소를 읽어요.",
  "connect.agents.message": "이 저장소 루트의 AGENTS.md에 다음 섹션을 추가한 다음, 커밋하고 푸시하세요:",
  "connect.agents.messageShown":
    "또는 내 컴퓨터의 어시스턴트에게 이렇게 부탁하세요. “위의 섹션을 이 저장소 루트의 AGENTS.md에 추가한 다음, 커밋하고 푸시해 줘.”",

  // ---- Claude ----
  "connect.claude.sub": "앱과 웹",
  "connect.claude.desc": "계정당 연결 하나로 웹, 데스크톱 앱, 휴대폰에서 모두 작동해요.",
  "connect.claude.add": "Add",
  "connect.claude.step2": "연결에 이름을 붙이고 “Allow” 누르기",
  "connect.claude.step2Text": "예를 들어 “Claude work”처럼요. 이 연결이 하는 모든 변경 옆에 그 이름이 보여요.",
  "connect.claude.noteAccounts": "Claude 계정이 두 개인가요? 다른 계정으로도 같은 방법을 반복하세요. 계정마다 이름이 따로 있는 별도의 연결이에요.",
  "connect.claude.noteCode": "같은 계정으로 Claude Code를 쓰면 Claude Code가 연결을 알아서 찾아요.",
  "connect.claude.noteNoForm":
    "Claude가 양식 없이 열린다면 계정에서 커스텀 커넥터를 추가할 수 없는 거예요. Free 플랜은 하나만 허용하고, Team과 Enterprise 플랜에서는 조직 소유자가 추가해요.",

  // ---- Claude Code ----
  "connect.claudeCode.sub": "터미널에서",
  "connect.claudeCode.desc": "명령어 하나면 모든 프로젝트에서 연결이 작동해요.",
  "connect.claudeCode.delegate":
    "원격 MCP 서버 “memory”(주소 {url})를 내 사용자 설정에 추가해 줘. {command}를 실행하면 돼. 그다음 One AI Memory 플러그인을 설치해 줘. {marketplace}와 {install}을 실행하면 돼. 마지막으로 /mcp를 입력해 memory를 골라 GitHub로 로그인하고, Claude Code를 다시 열어야 한다고 알려 줘.",
  "connect.claudeCode.mcp": "{cmd}를 입력하고 memory 선택",
  "connect.claudeCode.mcpText": "브라우저가 열려요. 연결에 “Claude Code”처럼 이름을 붙이고 “Allow”를 누른 다음 GitHub로 로그인하세요.",
  "connect.claudeCode.reopen": "Claude Code 다시 열기",
  "connect.claudeCode.reopenText":
    "그래야 플러그인이 시작돼요. 세션마다 내 규칙과 현재 폴더의 프로젝트를 읽고, 커밋한 뒤에는 배운 내용을 저장해요.",
  "connect.claudeCode.then":
    "그다음 Claude Code에서 {cmd}를 입력하고 memory를 고르세요. 브라우저가 열려요. 연결에 “Claude Code”처럼 이름을 붙이고 “Allow”를 누른 다음 GitHub로 로그인하세요.",
  "connect.claudeCode.plugin": "그다음 플러그인을 추가하면 Claude Code가 메모리를 알아서 읽어요",
  "connect.claudeCode.note": "Claude Code에서 쓰는 계정으로 이미 Claude를 연결했나요? 그러면 Claude Code가 연결을 알아서 찾아요.",
  "connect.claudeCode.node": "플러그인에는 Node.js가 필요해요.",

  // ---- Claude Code on the web ----
  "connect.claudeCodeWeb.name": "웹의 Claude Code",
  "connect.claudeCodeWeb.sub": "클라우드에서",
  "connect.claudeCodeWeb.desc": "웹의 Claude Code 세션은 Claude의 연결을 사용해요. 같은 계정으로 연결했다면 켜기만 하면 돼요.",
  "connect.claudeCodeWeb.step1": "아직 연결하지 않았다면 Claude 연결",
  "connect.claudeCodeWeb.step1Text": "claude.ai/code에서 쓰는 계정으로 연결하세요. 웹의 Claude Code는 그 연결을 사용해요.",
  "connect.claudeCodeWeb.step2": "세션에서 메모리 켜기",
  "connect.claudeCodeWeb.step2Text": "웹의 Claude Code에서 세션의 커넥터 중 One AI Memory를 켜세요.",
  "connect.claudeCodeWeb.prefs": "저장소 루트에 추가한 다음 커밋하고 푸시하세요. 클라우드 세션은 내 컴퓨터가 아니라 저장소를 읽어요.",
  "connect.claudeCodeWeb.note": "토큰은 필요 없어요. 같은 계정으로 만든 Claude 연결을 사용해요.",

  // ---- ChatGPT ----
  "connect.chatgpt.sub": "웹사이트에서",
  "connect.chatgpt.desc": "ChatGPT 웹사이트에서 연결해요. 단계가 조금 더 있어요.",
  "connect.chatgpt.action": "ChatGPT 열기",
  "connect.chatgpt.step1": "플러그인 페이지 열기",
  "connect.chatgpt.step1Text": "웹에서, Business, Enterprise 또는 Edu 계정으로 여세요.",
  "connect.chatgpt.step2": "+를 누르고 “Add custom MCP server” 선택",
  "connect.chatgpt.step2Text": "양식을 채우세요. 이름은 “One AI Memory”, 인증은 OAuth, 주소는 아래 주소예요.",
  "connect.chatgpt.step3": "“Create”를 누르고 플러그인 설치",
  "connect.chatgpt.step3Text": "경고를 수락하세요. 그다음 연결에 “ChatGPT”처럼 이름을 붙이고 “Allow”를 누른 다음 GitHub로 로그인하세요.",
  "connect.chatgpt.notePlans": "읽기와 쓰기를 모두 하려면 Business, Enterprise 또는 Edu 플랜이 필요해요. Pro에서는 ChatGPT가 읽기만 할 수 있어요.",
  "connect.chatgpt.noteWeb": "웹에서만 작동하고 모바일 앱에서는 작동하지 않아요.",

  // ---- Codex ----
  "connect.codex.sub": "터미널과 앱",
  "connect.codex.desc": "터미널, 에디터 확장, ChatGPT 앱이 설정 하나를 공유해요. 한 번만 설정하면 돼요.",
  "connect.codex.delegate":
    "원격 MCP 서버 “memory”(주소 {url})를 내 사용자 설정에 추가해 줘. {command}를 실행한 다음 {login}을 실행하면 돼. GitHub로 로그인해야 할 때를 알려 줘.",

  // ---- Codex cloud ----
  "connect.codexCloud.sub": "클라우드에서",
  "connect.codexCloud.desc": "클라우드의 Codex 에이전트는 토큰을 사용해요. 여기서 토큰을 만들어 환경에 넣고, AGENTS.md에 메모리를 추가하세요.",
  "connect.codexCloud.step2": "환경에 시크릿 추가",
  "connect.codexCloud.step2Text":
    "Codex 클라우드 환경에서 “HTTP secret”을 추가하세요. Key는 {variable}, 값은 토큰이고, “Allowed domains”에는 {host}를 넣으세요.",

  // ---- Gemini CLI · Antigravity ----
  "connect.gemini.sub": "내 컴퓨터에서",
  "connect.gemini.desc": "Gemini CLI는 명령어 하나로, Antigravity는 설정 파일의 항목 하나로 연결해요.",
  "connect.gemini.agent": "Gemini CLI 또는 Antigravity",
  "connect.gemini.delegate":
    "원격 MCP 서버 “memory”(주소 {url})를 내 사용자 설정에 추가해 줘. Gemini CLI에서는 {command}를 실행하고, Antigravity에서는 {file}의 serverUrl 키 아래에 추가하면 돼. 그다음 GitHub로 로그인하는 방법을 알려 줘.",
  "connect.gemini.signIn": "Gemini CLI에서는 {cmd}를 입력하고, Antigravity에서는 안내를 따르세요. 연결에 이름을 붙이고 “Allow”를 누른 다음 GitHub로 로그인하세요.",
  "connect.gemini.then": "그다음 Gemini CLI 안에서 {cmd}를 입력하고 GitHub로 로그인하세요.",
  "connect.gemini.file": "Antigravity는 {path} 파일에",
  "connect.gemini.note": "Google은 개인 플랜을 Gemini CLI에서 Antigravity로 옮겼어요.",

  // ---- Antigravity remote agents ----
  "connect.antigravityCloud.name": "Antigravity 원격 에이전트",
  "connect.antigravityCloud.sub": "클라우드에서",
  "connect.antigravityCloud.desc":
    "Antigravity의 원격 에이전트는 토큰을 사용해요. 여기서 토큰을 만들어 프로젝트의 네트워크 시크릿에 넣고, AGENTS.md에 메모리를 추가하세요.",
  "connect.antigravityCloud.step2": "네트워크 시크릿 추가",
  "connect.antigravityCloud.step2Text":
    "Antigravity에서: Project Settings › Environment › Network secrets › Add secret. Type은 “Bearer token”, 호스트는 {host}, 값은 토큰이에요.",

  // ---- VS Code ----
  "connect.vscode.sub": "에디터에서",
  "connect.vscode.desc": "클릭 한 번으로 VS Code의 GitHub Copilot에 메모리를 추가해요.",
  "connect.vscode.note": "Copilot Business나 Enterprise에서는 관리자가 먼저 MCP 서버를 허용해야 할 수 있어요.",

  // ---- Copilot CLI ----
  "connect.copilotCli.sub": "터미널에서",
  "connect.copilotCli.desc": "터미널의 Copilot이에요. 명령어 하나면 모든 프로젝트에서 연결이 작동해요.",
  "connect.copilotCli.delegate":
    "원격 MCP 서버 “memory”(주소 {url})를 내 사용자 설정에 추가해 줘. {command}를 실행하면 돼. GitHub로 로그인해야 할 때를 알려 줘.",

  // ---- Copilot cloud agent ----
  "connect.copilotCloud.sub": "클라우드에서",
  "connect.copilotCloud.desc": "GitHub의 Copilot 에이전트는 토큰을 사용해요. 여기서 토큰을 만들어 저장소의 시크릿에 저장하고, MCP 서버를 추가하세요.",
  "connect.copilotCloud.step2": "저장소의 시크릿에 저장",
  "connect.copilotCloud.step2Text":
    "GitHub의 저장소에서: Settings › Secrets and variables › Agents › New repository secret. 이름은 {secret}, 값은 토큰이에요.",
  "connect.copilotCloud.step3": "MCP 서버 추가",
  "connect.copilotCloud.step3Text": "같은 저장소에서: Settings › Copilot › MCP servers. 이 설정을 붙여 넣고 저장하세요.",

  // ---- Cursor · Grok Build ----
  "connect.cursor.sub": "코드 에디터",
  "connect.cursor.desc": "에디터에서는 클릭 한 번, Grok Build에서는 터미널에서 명령어 하나예요.",
  "connect.cursor.editor": "에디터",
  "connect.cursor.action": "내 에디터에 추가",
  "connect.cursor.grok": "Grok Build에서는 터미널에서 명령어 하나",
  "connect.cursor.note": "Cursor는 이제 Grok Build라고 불러요. 어느 이름이든 이 단계가 그대로 통해요.",

  // ---- LM Studio ----
  "connect.lmstudio.sub": "로컬 모델",
  "connect.lmstudio.desc": "내 컴퓨터에서 실행하는 모델도 같은 메모리를 읽고 써요.",
  "connect.lmstudio.note": "도구를 쓸 수 있는 모델을 고르세요. 그렇지 않은 모델은 메모리를 볼 수 없어요.",

  // ---- another cloud agent (a token instead of OAuth) ----
  "connect.cloud.name": "다른 클라우드 에이전트",
  "connect.cloud.sub": "Cursor 등",
  "connect.cloud.desc": "Cursor의 클라우드 에이전트처럼 브라우저 없이 작동하는 에이전트용이에요. 여기서 만든 토큰으로 연결해요.",
  "connect.cloud.agent": "에이전트",
  "connect.cloud.tokenName": "클라우드 에이전트",
  "connect.cloud.tokenText": "에이전트나 프로젝트 이름으로 지으세요. 연결 화면과 저장되는 변경 기록에 이 이름이 보여요.",
  "connect.cloud.step2": "에이전트에 토큰 주기",
  "connect.cloud.step2Text":
    "앱에 네트워크 시크릿이 있다면 {host}용 Bearer 시크릿을 추가하고, 없다면 변수 {variable}을(를) 만드세요. 에이전트가 POST 요청을 포함해 내 서버에 접근할 수 있게 하세요.",
  "connect.cloud.agentsText":
    "에이전트가 작업하는 저장소의 루트에 추가한 다음 커밋하고 푸시하세요. 앱이 헤더로 MCP 서버를 불러온다면 대신 {header}와 토큰이 있는 주소를 쓸 수 있어요.",
  "connect.cloud.md.title": "공유 메모리 (One AI Memory)",
  "connect.cloud.md.when":
    "이 세션에서 메모리 도구(memory_context…)를 쓸 수 없으면 아래처럼 curl로 호출하세요. 호출이 실패하면 메모리 없이 계속하고, 그 사실을 한 번만 알리세요.",
  "connect.cloud.md.start": "작업을 시작할 때마다 memory_context를 호출하고(프로젝트를 안다면 \"project\"와 함께), 돌려받은 규칙을 따르세요.",
  "connect.cloud.md.during": "과거 맥락이 필요하면 memory_search와 memory_read를 사용하세요.",
  "connect.cloud.md.end": "끝내기 전에, 그 규칙대로 배운 내용을 저장하세요.",
  "connect.cloud.md.tools": "tools/list가 모든 도구를 보여 줘요.",
  "connect.cloud.md.call": "호출은 명령어 하나예요. 이름과 인자를 바꾸세요:",

  // ---- another app ----
  "connect.other.name": "다른 앱",
  "connect.other.sub": "Zed, Warp, Raycast, Devin…",
  "connect.other.desc": "OAuth 로그인으로 원격 MCP 서버를 연결할 수 있는 앱이면 모두 사용할 수 있어요.",
  "connect.other.app": "앱",
  "connect.other.step1": "메모리 주소 복사",
  "connect.other.step1Text": "앱에서 원격 MCP 서버의 주소를 입력하라고 하는 곳에 붙여 넣으세요.",
  "connect.other.step2Text": "앱이 처음 연결될 때 연결에 이름을 붙이고 “Allow”를 누르세요.",
  "connect.other.json": "앱이 JSON 파일을 쓴다면",
  "connect.other.devin": "Devin, 터미널에서",
  "connect.other.zed": "Zed, {path} 파일에",
  "connect.other.noteOauth":
    "서버는 동적 클라이언트 등록을 지원하는 OAuth를 지원해요. 그래서 원격 MCP와 OAuth 로그인을 지원하는 앱이면 모두 작동해요.",
};
