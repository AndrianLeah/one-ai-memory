/** Japanese texts for the "connect" part of the interface: same keys as connect.it.ts. */
import type { connectIt } from "./connect.it.ts";

export const connectJa: Record<keyof typeof connectIt, string> = {
  // ---- page "Connect an assistant" ----
  "connect.title": "アシスタントを接続",
  "connect.lede": "お使いのアプリを選べば、接続の準備はこちらで行います。あなたの作業は、アクセスを許可して GitHub でサインインするだけです。",
  "connect.back": "接続",
  "connect.backLabel": "接続に戻る",

  // ---- picker ----
  "connect.listLabel": "接続できるアプリ",
  "connect.group.claude": "Claude",
  "connect.group.chatgpt": "ChatGPT",
  "connect.group.gemini": "Gemini",
  "connect.group.copilot": "GitHub Copilot",
  "connect.group.other": "その他のアプリ",
  "connect.effort.click": "ワンクリック",
  "connect.effort.command": "コマンド1つ",
  "connect.effort.steps": "数ステップ",
  "connect.placesLabel": "{app}を使う場所",

  // ---- shared pieces of the instructions ----
  "connect.copy": "コピー",
  "connect.copied": "コピーしました",
  "connect.copyFailed": "コピーできませんでした。テキストは選択済みなので、ご自分でコピーしてください。",
  "connect.newTab": "（新しいタブで開きます）",
  "connect.manual": "手動で設定しますか？",
  "connect.open": "入力済みの状態で{app}を開く",
  "connect.openText": "メモリの名前とアドレスはすでに入力されています。「{button}」を押してください。",
  "connect.addTo": "{app}に追加",
  "connect.signIn": "GitHub でサインイン",
  "connect.signInText": "メモリを所有する GitHub アカウントで行います。",
  "connect.allowStep": "アクセスを許可して GitHub でサインイン",
  "connect.consent": "接続に「{example}」などの名前を付けて、「Allow」を押します。",
  "connect.browserSignIn": "{app}がブラウザを開きます。接続に「{example}」などの名前を付けて、「Allow」を押し、GitHub でサインインしてください。",
  "connect.delegateTitle": "{app}にまかせる",
  "connect.delegateText": "このメッセージを{app}に貼り付けてください。メモリを追加し、GitHub でのサインインが必要になったら知らせてくれます。",
  "connect.orCommand": "またはターミナルでコマンドを自分で実行",
  "connect.orCommands": "またはターミナルで2つのコマンドを自分で実行",
  "connect.orFile": "または {path} ファイルに追加",
  "connect.address": "メモリのアドレス",

  // ---- the message to paste into a new chat, and the custom instruction it writes ----
  "connect.onboard.title": "接続済みですか？新しいチャットにこれを貼り付けてください",
  "connect.onboard.step": "新しいチャットにこれを貼り付ける",
  "connect.onboard.text": "アシスタントがメモリを読み込み、すべてのチャットで有効にして、あなたについて知っていることを教えてくれます。",
  "connect.onboard.message":
    "あなたを、アシスタント間で共有する私のメモリ「One AI Memory」に接続しました。\n1. いますぐ memory_context を呼び出し、返ってきたルールに従ってください。\n2. 恒久的にしてください。自分の指示ファイル（CLAUDE.md、AGENTS.md、GEMINI.md など）を編集できるなら、次の1行がまだなければ追加してください：「{instruction}」編集できない場合は、設定のどこに貼り付ければよいか正確に教えてください。\n3. そのうえで、私についていま知っていることを1文で教えてください。うまく動いているか確認したいので。",
  "connect.prefs.titleIn": "任意：{file} に1行追加",
  "connect.prefs.instruction":
    "毎回の会話の始めに、私のメモリの memory_context ツールを呼び出し、返ってきたルールに従ってください。",

  // ---- the check at the end of every guide ----
  "connect.check.waiting": "接続を待っています…",
  "connect.check.waitingText": "{app}が接続すると、このページが自動で気づきます。",
  "connect.check.waitingCall": "最初の呼び出しを待っています",
  "connect.check.waitingCallText": "{app}で何か作業を始めてください。このページが自動で気づきます。",
  "connect.check.connected": "接続しました：{name}",
  "connect.check.called": "接続しました：{name}がメモリを呼び出しました",
  "connect.check.connectedText": "{connections}にあります。",
  "connect.check.connections": "接続",
  "connect.check.stopped": "まだ接続が見つかりません",
  "connect.check.stoppedText": "10分たったので確認をやめました。手順を終えているなら、もう一度確認してください。",
  "connect.check.again": "もう一度確認",

  // ---- tokens, for agents that work without a browser ----
  "connect.token.title": "トークンを作成",
  "connect.token.text": "名前は入力済みです。「接続」と、保存される変更に表示されます。",
  "connect.token.nameLabel": "トークンの名前",
  "connect.token.create": "トークンを作成",
  "connect.token.created": "トークン「{name}」を作成しました。「接続」にあります。",
  "connect.token.failed": "トークンを作成できませんでした：{error}",
  "connect.token.onlyNow": "トークンが表示されるのは今だけです。コピーしてください。",
  "connect.token.noteLead": "トークンがあれば、読んだ人は誰でもあなたのメモリを開けます。",
  "connect.token.note":
    "エージェントと、そこで実行されるものはすべてトークンを読めます。必要なアクセス権だけを与え（「接続」のアクセス権）、疑わしいときは解除してください。",

  // ---- the AGENTS.md step of the cloud guides ----
  "connect.agents.title": "メモリを AGENTS.md に追加",
  "connect.agents.text":
    "エージェントが作業するリポジトリのルートに追加し、コミットしてプッシュします。クラウドのエージェントが読むのは、あなたのコンピューターではなくリポジトリだからです。",
  "connect.agents.message": "このセクションを、このリポジトリのルートの AGENTS.md に追加し、コミットしてプッシュしてください：",
  "connect.agents.messageShown":
    "またはお使いのコンピューターのアシスタントに頼みます：「上のセクションを、このリポジトリのルートの AGENTS.md に追加し、コミットしてプッシュしてください。」",

  // ---- Claude ----
  "connect.claude.sub": "アプリとウェブ",
  "connect.claude.desc": "接続はアカウントごとに1つ。ウェブ、デスクトップアプリ、スマートフォンで使えます。",
  "connect.claude.add": "追加",
  "connect.claude.step2": "接続に名前を付けて「Allow」を押す",
  "connect.claude.step2Text": "たとえば「Claude 仕事用」。その名前が、行ったすべての変更の横に表示されます。",
  "connect.claude.noteAccounts": "Claude のアカウントが2つある場合は、もう一方でも繰り返してください。アカウントごとに別の接続となり、それぞれ名前を付けます。",
  "connect.claude.noteCode": "同じアカウントで Claude Code を使っていれば、Claude Code は接続を自動で見つけます。",
  "connect.claude.noteNoForm":
    "フォームが表示されないまま Claude が開く場合、そのアカウントではカスタムコネクターを追加できません。Free プランでは1つだけ使え、Team と Enterprise プランでは組織のオーナーが追加します。",

  // ---- Claude Code ----
  "connect.claudeCode.sub": "ターミナルで",
  "connect.claudeCode.desc": "コマンド1つで、すべてのプロジェクトで接続が使えます。",
  "connect.claudeCode.delegate":
    "リモート MCP サーバー「memory」（{url}）を、ユーザー設定に追加してください。{command} を実行します。続けて One AI Memory のプラグインをインストールしてください。{marketplace} と {install} を実行します。最後に、/mcp と入力して memory を選び GitHub でサインインすること、そして Claude Code を開き直すことを、私に伝えてください。",
  "connect.claudeCode.mcp": "{cmd} と入力して memory を選ぶ",
  "connect.claudeCode.mcpText": "ブラウザが開きます。接続に「Claude Code」などの名前を付けて、「Allow」を押し、GitHub でサインインしてください。",
  "connect.claudeCode.reopen": "Claude Code を開き直す",
  "connect.claudeCode.reopenText":
    "プラグインを起動するためです。セッションのたびに、あなたのルールと今いるフォルダのプロジェクトを読み、コミットの後には学んだことを保存します。",
  "connect.claudeCode.then":
    "そのあと Claude Code で {cmd} と入力し、memory を選びます。ブラウザが開くので、接続に「Claude Code」などの名前を付けて、「Allow」を押し、GitHub でサインインしてください。",
  "connect.claudeCode.plugin": "次にプラグインを追加すると、Claude Code が自分でメモリを読むようになります",
  "connect.claudeCode.note": "Claude Code で使うのと同じアカウントで Claude をすでに接続していますか？それなら、Claude Code は接続を自動で見つけます。",
  "connect.claudeCode.node": "プラグインには Node.js が必要です。",

  // ---- Claude Code on the web ----
  "connect.claudeCodeWeb.name": "ウェブ版 Claude Code",
  "connect.claudeCodeWeb.sub": "クラウドで",
  "connect.claudeCodeWeb.desc": "ウェブ版 Claude Code のセッションは Claude の接続を使います。同じアカウントで作成済みなら、オンにするだけです。",
  "connect.claudeCodeWeb.step1": "まだなら Claude を接続",
  "connect.claudeCodeWeb.step1Text": "claude.ai/code で使うアカウントで行います。ウェブ版 Claude Code はその接続を使います。",
  "connect.claudeCodeWeb.step2": "セッションでメモリをオンにする",
  "connect.claudeCodeWeb.step2Text": "ウェブ版 Claude Code で、セッションのコネクターの中から One AI Memory をオンにします。",
  "connect.claudeCodeWeb.prefs": "リポジトリのルートに追加し、コミットしてプッシュします。クラウドのセッションが読むのは、あなたのコンピューターではなくリポジトリだからです。",
  "connect.claudeCodeWeb.note": "トークンは不要です。同じアカウントで作成した Claude の接続を使います。",

  // ---- ChatGPT ----
  "connect.chatgpt.sub": "ウェブサイトで",
  "connect.chatgpt.desc": "ChatGPT のウェブサイトから接続します。手順は少し多めです。",
  "connect.chatgpt.action": "ChatGPT を開く",
  "connect.chatgpt.step1": "プラグインのページを開く",
  "connect.chatgpt.step1Text": "ウェブで、Business、Enterprise、Edu のいずれかのアカウントで行います。",
  "connect.chatgpt.step2": "+ を押して「Add custom MCP server」を選ぶ",
  "connect.chatgpt.step2Text": "フォームに入力します。名前は「One AI Memory」、認証は OAuth、アドレスはこちらです。",
  "connect.chatgpt.step3": "「Create」を押してプラグインをインストール",
  "connect.chatgpt.step3Text": "警告を承認します。そのあと接続に「ChatGPT」などの名前を付けて、「Allow」を押し、GitHub でサインインしてください。",
  "connect.chatgpt.notePlans": "読み取りと書き込みの完全なアクセスには、Business、Enterprise、Edu のいずれかのプランが必要です。Pro では ChatGPT は読み取りしかできません。",
  "connect.chatgpt.noteWeb": "ウェブ版のみで動作し、モバイルアプリでは使えません。",

  // ---- Codex ----
  "connect.codex.sub": "ターミナルとアプリ",
  "connect.codex.desc": "ターミナル、エディタ拡張、ChatGPT アプリは設定を共有しています。1回設定すれば済みます。",
  "connect.codex.delegate":
    "リモート MCP サーバー「memory」（{url}）を、ユーザー設定に追加してください。{command} を実行し、続けて {login} を実行します。GitHub でサインインが必要になったら、私に伝えてください。",

  // ---- Codex cloud ----
  "connect.codexCloud.sub": "クラウドで",
  "connect.codexCloud.desc": "クラウドの Codex エージェントはトークンを使います。ここで作成して環境に入れ、メモリを AGENTS.md に追加します。",
  "connect.codexCloud.step2": "環境にシークレットを追加",
  "connect.codexCloud.step2Text":
    "Codex のクラウド環境で「HTTP secret」を追加します。Key は {variable}、値はトークン、「Allowed domains」には {host} を入れてください。",

  // ---- Gemini CLI · Antigravity ----
  "connect.gemini.sub": "お使いのコンピューターで",
  "connect.gemini.desc": "Gemini CLI はコマンド1つで、Antigravity は設定ファイルへの1項目で接続します。",
  "connect.gemini.agent": "Gemini CLI または Antigravity",
  "connect.gemini.delegate":
    "リモート MCP サーバー「memory」（{url}）を、ユーザー設定に追加してください。Gemini CLI では {command} を実行し、Antigravity では {file} の serverUrl キーの下に追加します。そのあと、GitHub でのサインイン方法を私に教えてください。",
  "connect.gemini.signIn": "Gemini CLI では {cmd} と入力し、Antigravity では表示される案内に従ってください。接続に名前を付けて「Allow」を押し、GitHub でサインインします。",
  "connect.gemini.then": "そのあと Gemini CLI の中で {cmd} と入力し、GitHub でサインインしてください。",
  "connect.gemini.file": "Antigravity の場合は、ファイル {path} に",
  "connect.gemini.note": "Google は、個人向けプランを Gemini CLI から Antigravity に移しました。",

  // ---- Antigravity remote agents ----
  "connect.antigravityCloud.name": "Antigravity のリモートエージェント",
  "connect.antigravityCloud.sub": "クラウドで",
  "connect.antigravityCloud.desc":
    "Antigravity のリモートエージェントはトークンを使います。ここで作成してプロジェクトのネットワークシークレットに入れ、メモリを AGENTS.md に追加します。",
  "connect.antigravityCloud.step2": "ネットワークシークレットを追加",
  "connect.antigravityCloud.step2Text":
    "Antigravity で Project Settings › Environment › Network secrets › Add secret を開きます。Type は「Bearer token」、host は {host}、値にはトークンを入れてください。",

  // ---- VS Code ----
  "connect.vscode.sub": "エディタで",
  "connect.vscode.desc": "ワンクリックで、VS Code の GitHub Copilot にメモリを追加します。",
  "connect.vscode.note": "Copilot Business または Enterprise では、先に管理者が MCP サーバーを許可する必要がある場合があります。",

  // ---- Copilot CLI ----
  "connect.copilotCli.sub": "ターミナルで",
  "connect.copilotCli.desc": "ターミナルの Copilot：コマンド1つで、すべてのプロジェクトで接続が使えます。",
  "connect.copilotCli.delegate":
    "リモート MCP サーバー「memory」（{url}）を、ユーザー設定に追加してください。{command} を実行します。GitHub でサインインが必要になったら、私に伝えてください。",

  // ---- Copilot cloud agent ----
  "connect.copilotCloud.sub": "クラウドで",
  "connect.copilotCloud.desc": "GitHub 上の Copilot のエージェントはトークンを使います。ここで作成してリポジトリのシークレットに保存し、MCP サーバーを追加します。",
  "connect.copilotCloud.step2": "リポジトリのシークレットに保存",
  "connect.copilotCloud.step2Text":
    "GitHub のリポジトリで Settings › Secrets and variables › Agents › New repository secret を開きます。名前は {secret}、値にはトークンを入れてください。",
  "connect.copilotCloud.step3": "MCP サーバーを追加",
  "connect.copilotCloud.step3Text": "同じリポジトリで Settings › Copilot › MCP servers を開きます。この設定を貼り付けて保存してください。",

  // ---- Cursor · Grok Build ----
  "connect.cursor.sub": "コードエディタ",
  "connect.cursor.desc": "エディタならワンクリック、Grok Build ならターミナルでコマンド1つです。",
  "connect.cursor.editor": "エディタ",
  "connect.cursor.action": "エディタに追加",
  "connect.cursor.grok": "Grok Build なら、ターミナルでコマンド1つ",
  "connect.cursor.note": "Cursor は現在 Grok Build と呼ばれています。この手順はどちらの名前でも使えます。",

  // ---- LM Studio ----
  "connect.lmstudio.sub": "ローカルモデル",
  "connect.lmstudio.desc": "お使いのコンピューターで動かすモデルも、同じメモリを読み書きできます。",
  "connect.lmstudio.note": "ツールを使えるモデルを選んでください。使えないモデルにはメモリが見えません。",

  // ---- another cloud agent (a token instead of OAuth) ----
  "connect.cloud.name": "別のクラウドエージェント",
  "connect.cloud.sub": "Cursor ほか",
  "connect.cloud.desc": "Cursor のクラウドエージェントのように、ブラウザなしで動くエージェント向けです。ここで作成するトークンで接続します。",
  "connect.cloud.agent": "エージェント",
  "connect.cloud.tokenName": "クラウドエージェント",
  "connect.cloud.tokenText": "エージェントやプロジェクトにちなんだ名前を付けてください。「接続」と、保存される変更にその名前が表示されます。",
  "connect.cloud.step2": "エージェントにトークンを渡す",
  "connect.cloud.step2Text":
    "アプリにネットワークシークレットがあれば、{host} 用の Bearer を追加します。なければ変数 {variable} を作成してください。エージェントがあなたのサーバーに、POST リクエストを含めて接続できるようにします。",
  "connect.cloud.agentsText":
    "エージェントが作業するリポジトリのルートに追加し、コミットしてプッシュします。アプリがヘッダーで MCP サーバーを読み込む場合は、代わりに {header} とトークンを使ったアドレスも使えます。",
  "connect.cloud.md.title": "共有メモリ（One AI Memory）",
  "connect.cloud.md.when":
    "このセッションでメモリのツール（memory_context など）が使えない場合は、以下のように curl で呼び出してください。呼び出しが失敗したら、メモリなしで続け、その旨を一度だけ伝えてください。",
  "connect.cloud.md.start": "各タスクの始めに memory_context を呼び出し（プロジェクトがわかれば \"project\" を付けて）、返ってきたルールに従ってください。",
  "connect.cloud.md.during": "過去の文脈が必要なときは、memory_search と memory_read を使ってください。",
  "connect.cloud.md.end": "終える前に、そのルールに従って学んだことを保存してください。",
  "connect.cloud.md.tools": "tools/list がすべてのツールを一覧にします。",
  "connect.cloud.md.call": "呼び出しはそれぞれコマンド1つです。name と arguments を変えてください：",

  // ---- another app ----
  "connect.other.name": "別のアプリ",
  "connect.other.sub": "Zed、Warp、Raycast、Devin…",
  "connect.other.desc": "OAuth サインインでリモート MCP サーバーを接続できるアプリなら、どれでも使えます。",
  "connect.other.app": "アプリ",
  "connect.other.step1": "メモリのアドレスをコピー",
  "connect.other.step1Text": "アプリがリモート MCP サーバーのアドレスを尋ねる場所に貼り付けてください。",
  "connect.other.step2Text": "アプリが初めて接続するとき、接続に名前を付けて「Allow」を押します。",
  "connect.other.json": "アプリが JSON ファイルを使う場合",
  "connect.other.devin": "Devin（ターミナルで）",
  "connect.other.zed": "Zed（ファイル {path} で）",
  "connect.other.noteOauth":
    "このサーバーは動的クライアント登録つきの OAuth に対応しているので、リモート MCP と OAuth サインインを備えたアプリならどれでも動作します。",
};
