/** Brazilian Portuguese texts for the "connect" part of the interface: same keys as connect.it.ts. */
import type { connectIt } from "./connect.it.ts";

export const connectPt: Record<keyof typeof connectIt, string> = {
  // ---- page "Connect an assistant" ----
  "connect.title": "Conectar um assistente",
  "connect.lede": "Escolha o app que você usa e eu preparo a conexão. Para você só resta permitir o acesso e entrar com o GitHub.",
  "connect.back": "Conexões",
  "connect.backLabel": "Voltar para Conexões",

  // ---- picker ----
  "connect.listLabel": "Apps para conectar",
  "connect.group.claude": "Claude",
  "connect.group.chatgpt": "ChatGPT",
  "connect.group.gemini": "Gemini",
  "connect.group.copilot": "GitHub Copilot",
  "connect.group.other": "Outros apps",
  "connect.effort.click": "Um clique",
  "connect.effort.command": "Um comando",
  "connect.effort.steps": "Alguns passos",
  "connect.placesLabel": "Onde você usa o {app}",

  // ---- shared pieces of the instructions ----
  "connect.copy": "Copiar",
  "connect.copied": "Copiado",
  "connect.copyFailed": "Não foi possível copiar: o texto está selecionado, então você mesmo pode copiá-lo.",
  "connect.newTab": "(abre em uma nova aba)",
  "connect.manual": "Prefere fazer à mão?",
  "connect.open": "Abrir o {app} com tudo já preenchido",
  "connect.openText": "O nome e o endereço da memória já estão escritos: aperte “{button}”.",
  "connect.addTo": "Adicionar ao {app}",
  "connect.signIn": "Entrar com o GitHub",
  "connect.signInText": "Com a conta do GitHub dona da memória.",
  "connect.allowStep": "Permita o acesso e entre com o GitHub",
  "connect.consent": "Dê um nome à conexão, por exemplo “{example}”, e aperte “Permitir”.",
  "connect.browserSignIn": "O {app} abre seu navegador: dê um nome à conexão, por exemplo “{example}”, aperte “Permitir” e entre com o GitHub.",
  "connect.delegateTitle": "Deixe o {app} fazer",
  "connect.delegateText": "Cole esta mensagem no {app}: ele adiciona a memória e avisa quando entrar com o GitHub.",
  "connect.orCommand": "Ou execute você mesmo o comando no terminal",
  "connect.orCommands": "Ou execute você mesmo os dois comandos no terminal",
  "connect.orFile": "Ou adicione ao arquivo {path}",
  "connect.address": "O endereço da memória",

  // ---- the message to paste into a new chat, and the custom instruction it writes ----
  "connect.onboard.title": "Já conectou? Cole isto em um chat novo",
  "connect.onboard.step": "Cole isto em um chat novo",
  "connect.onboard.text": "O assistente carrega sua memória, a mantém ativa em todo chat e conta o que sabe sobre você.",
  "connect.onboard.message":
    "Acabei de conectar você ao One AI Memory, minha memória compartilhada entre assistentes.\n1. Chame memory_context agora e siga as regras que ele retornar.\n2. Torne isso permanente: se você puder editar seu arquivo de instruções (CLAUDE.md, AGENTS.md, GEMINI.md…), adicione esta linha se ela ainda não estiver lá: “{instruction}” Se não puder, me diga exatamente onde colá-la nas suas configurações.\n3. Depois me diga em uma frase o que você agora sabe sobre mim, para eu ver que funciona.",
  "connect.prefs.titleIn": "Opcional: uma linha em {file}",
  "connect.prefs.instruction":
    "No começo de toda conversa, chame a ferramenta memory_context da minha memória e siga as regras que ela retornar.",

  // ---- the check at the end of every guide ----
  "connect.check.waiting": "Esperando a conexão…",
  "connect.check.waitingText": "Esta página percebe sozinha quando o {app} se conecta.",
  "connect.check.waitingCall": "Esperando a primeira chamada",
  "connect.check.waitingCallText": "Comece uma tarefa com o {app}: esta página percebe sozinha.",
  "connect.check.connected": "Conectado: {name}",
  "connect.check.called": "Conectado: {name} chamou a memória",
  "connect.check.connectedText": "Está em {connections}.",
  "connect.check.connections": "Conexões",
  "connect.check.stopped": "Ainda não vejo a conexão",
  "connect.check.stoppedText": "Parei de verificar após 10 minutos. Se você já terminou os passos, verifique de novo.",
  "connect.check.again": "Verificar de novo",

  // ---- tokens, for agents that work without a browser ----
  "connect.token.title": "Criar um token",
  "connect.token.text": "O nome já está preenchido: você o verá em Conexões e nas alterações que ele salvar.",
  "connect.token.nameLabel": "Nome do token",
  "connect.token.create": "Criar o token",
  "connect.token.created": "Token “{name}” criado: está em Conexões.",
  "connect.token.failed": "O token não foi criado: {error}",
  "connect.token.onlyNow": "Você só vê o token agora: copie-o.",
  "connect.token.noteLead": "O token abre sua memória para quem o ler.",
  "connect.token.note":
    "No agente, o próprio agente e tudo o que ele executa podem lê-lo: dê só o acesso de que ele precisa (Acesso, em Conexões) e revogue-o se tiver dúvida.",

  // ---- the AGENTS.md step of the cloud guides ----
  "connect.agents.title": "Adicionar a memória ao AGENTS.md",
  "connect.agents.text":
    "Na raiz do repositório em que o agente trabalha, e depois faça commit e push: um agente na nuvem lê o repositório, não o seu computador.",
  "connect.agents.message": "Adicione esta seção ao AGENTS.md na raiz deste repositório e depois faça commit e push:",
  "connect.agents.messageShown":
    "Ou peça ao assistente do seu computador: “Adicione a seção acima ao AGENTS.md na raiz deste repositório e depois faça commit e push.”",

  // ---- Claude ----
  "connect.claude.sub": "App e web",
  "connect.claude.desc": "Uma conexão por conta: funciona na web, no app de computador e no celular.",
  "connect.claude.add": "Adicionar",
  "connect.claude.step2": "Dê um nome à conexão e aperte “Permitir”",
  "connect.claude.step2Text": "Por exemplo “Claude trabalho”: você verá esse nome ao lado de cada alteração que ele fizer.",
  "connect.claude.noteAccounts": "Duas contas do Claude? Repita com a outra: cada conta é uma conexão à parte, com seu próprio nome.",
  "connect.claude.noteCode": "O Claude Code encontra a conexão sozinho se você o usar com a mesma conta.",
  "connect.claude.noteNoForm":
    "Se o Claude abrir sem o formulário, sua conta não pode adicionar um conector personalizado: o plano Free permite só um, e nos planos Team e Enterprise quem adiciona é um dono da organização.",

  // ---- Claude Code ----
  "connect.claudeCode.sub": "No terminal",
  "connect.claudeCode.desc": "Um comando, e a conexão funciona em todos os seus projetos.",
  "connect.claudeCode.delegate":
    "Adicione o servidor MCP remoto “memory” em {url} à minha configuração de usuário: execute {command}. Depois instale o plugin do One AI Memory: execute {marketplace} e {install}. Por fim, lembre-me de digitar /mcp e escolher memory para entrar com o GitHub, e de abrir o Claude Code de novo.",
  "connect.claudeCode.mcp": "Digite {cmd} e escolha memory",
  "connect.claudeCode.mcpText": "Seu navegador abre: dê um nome à conexão, por exemplo “Claude Code”, aperte “Permitir” e entre com o GitHub.",
  "connect.claudeCode.reopen": "Abra o Claude Code de novo",
  "connect.claudeCode.reopenText":
    "Para o plugin iniciar: a cada sessão ele lê suas regras e o projeto da pasta em que você está, e depois de um commit salva o que aprendeu.",
  "connect.claudeCode.then":
    "Depois digite {cmd} no Claude Code e escolha memory. Seu navegador abre: dê um nome à conexão, por exemplo “Claude Code”, aperte “Permitir” e entre com o GitHub.",
  "connect.claudeCode.plugin": "Depois adicione o plugin, para o Claude Code ler a memória sozinho",
  "connect.claudeCode.note": "Já conectou o Claude com a conta que usa no Claude Code? Então o Claude Code encontra a conexão sozinho.",
  "connect.claudeCode.node": "O plugin precisa do Node.js.",

  // ---- Claude Code on the web ----
  "connect.claudeCodeWeb.name": "Claude Code na web",
  "connect.claudeCodeWeb.sub": "Na nuvem",
  "connect.claudeCodeWeb.desc": "As sessões do Claude Code na web usam a conexão do Claude: se você a fez com a mesma conta, basta ativá-la.",
  "connect.claudeCodeWeb.step1": "Conecte o Claude, se ainda não conectou",
  "connect.claudeCodeWeb.step1Text": "Com a conta que você usa em claude.ai/code: o Claude Code na web usa essa conexão.",
  "connect.claudeCodeWeb.step2": "Ative a memória na sessão",
  "connect.claudeCodeWeb.step2Text": "No Claude Code na web, ative o One AI Memory entre os conectores da sessão.",
  "connect.claudeCodeWeb.prefs": "Na raiz do repositório, e depois faça commit e push: a sessão na nuvem lê o repositório, não o seu computador.",
  "connect.claudeCodeWeb.note": "Não precisa de token: usa a conexão do Claude feita com a mesma conta.",

  // ---- ChatGPT ----
  "connect.chatgpt.sub": "No site",
  "connect.chatgpt.desc": "Conecta pelo site do ChatGPT, com alguns passos a mais.",
  "connect.chatgpt.action": "Abrir o ChatGPT",
  "connect.chatgpt.step1": "Abra a página de plugins",
  "connect.chatgpt.step1Text": "Na web, com uma conta Business, Enterprise ou Edu.",
  "connect.chatgpt.step2": "Aperte + e escolha “Add custom MCP server”",
  "connect.chatgpt.step2Text": "Preencha o formulário: nome “One AI Memory”, autenticação OAuth e este endereço.",
  "connect.chatgpt.step3": "Aperte “Create” e instale o plugin",
  "connect.chatgpt.step3Text": "Aceite o aviso. Depois dê um nome à conexão, por exemplo “ChatGPT”, aperte “Permitir” e entre com o GitHub.",
  "connect.chatgpt.notePlans": "O acesso completo de leitura e escrita exige um plano Business, Enterprise ou Edu: no Pro, o ChatGPT só pode ler.",
  "connect.chatgpt.noteWeb": "Funciona só na web, não no app de celular.",

  // ---- Codex ----
  "connect.codex.sub": "Terminal e app",
  "connect.codex.desc": "O terminal, a extensão do editor e o app do ChatGPT compartilham uma configuração: basta fazê-la uma vez.",
  "connect.codex.delegate":
    "Adicione o servidor MCP remoto “memory” em {url} à minha configuração de usuário: execute {command} e depois {login}. Avise-me quando eu precisar entrar com o GitHub.",

  // ---- Codex cloud ----
  "connect.codexCloud.sub": "Na nuvem",
  "connect.codexCloud.desc": "Os agentes do Codex na nuvem usam um token: você o cria aqui, coloca no ambiente e adiciona a memória ao AGENTS.md.",
  "connect.codexCloud.step2": "Adicione o segredo ao ambiente",
  "connect.codexCloud.step2Text":
    "No ambiente do Codex na nuvem, adicione um “HTTP secret”: {variable} como Key, o token como valor, e {host} em “Allowed domains”.",

  // ---- Gemini CLI · Antigravity ----
  "connect.gemini.sub": "No seu computador",
  "connect.gemini.desc": "O Gemini CLI conecta com um comando, o Antigravity com uma entrada no arquivo de configuração.",
  "connect.gemini.agent": "Gemini CLI ou Antigravity",
  "connect.gemini.delegate":
    "Adicione o servidor MCP remoto “memory” em {url} à minha configuração de usuário: no Gemini CLI execute {command}; no Antigravity adicione-o a {file} na chave serverUrl. Depois me diga como entrar com o GitHub.",
  "connect.gemini.signIn": "No Gemini CLI digite {cmd}, no Antigravity siga o que ele pedir: dê um nome à conexão, aperte “Permitir” e entre com o GitHub.",
  "connect.gemini.then": "Depois, dentro do Gemini CLI, digite {cmd} e entre com o GitHub.",
  "connect.gemini.file": "Para o Antigravity, no arquivo {path}",
  "connect.gemini.note": "O Google passou os planos pessoais do Gemini CLI para o Antigravity.",

  // ---- Antigravity remote agents ----
  "connect.antigravityCloud.name": "Agentes remotos do Antigravity",
  "connect.antigravityCloud.sub": "Na nuvem",
  "connect.antigravityCloud.desc":
    "Os agentes remotos do Antigravity usam um token: você o cria aqui, coloca nos segredos de rede do projeto e adiciona a memória ao AGENTS.md.",
  "connect.antigravityCloud.step2": "Adicione o segredo de rede",
  "connect.antigravityCloud.step2Text":
    "No Antigravity: Project Settings › Environment › Network secrets › Add secret. Tipo “Bearer token”, host {host}, o token como valor.",

  // ---- VS Code ----
  "connect.vscode.sub": "No editor",
  "connect.vscode.desc": "Um clique adiciona a memória ao GitHub Copilot no VS Code.",
  "connect.vscode.note": "Com o Copilot Business ou Enterprise, um administrador pode precisar liberar antes os servidores MCP.",

  // ---- Copilot CLI ----
  "connect.copilotCli.sub": "No terminal",
  "connect.copilotCli.desc": "O Copilot no terminal: um comando, e a conexão funciona em todos os seus projetos.",
  "connect.copilotCli.delegate":
    "Adicione o servidor MCP remoto “memory” em {url} à minha configuração de usuário: execute {command}. Avise-me quando eu precisar entrar com o GitHub.",

  // ---- Copilot cloud agent ----
  "connect.copilotCloud.sub": "Na nuvem",
  "connect.copilotCloud.desc": "O agente do Copilot no GitHub usa um token: você o cria aqui, guarda entre os segredos do repositório e adiciona o servidor MCP.",
  "connect.copilotCloud.step2": "Guarde-o entre os segredos do repositório",
  "connect.copilotCloud.step2Text":
    "No GitHub, no repositório: Settings › Secrets and variables › Agents › New repository secret. Nome {secret}, o token como valor.",
  "connect.copilotCloud.step3": "Adicione o servidor MCP",
  "connect.copilotCloud.step3Text": "Ainda no repositório: Settings › Copilot › MCP servers. Cole esta configuração e salve.",

  // ---- Cursor · Grok Build ----
  "connect.cursor.sub": "Editor de código",
  "connect.cursor.desc": "Um clique no editor, ou um comando no terminal com o Grok Build.",
  "connect.cursor.editor": "o editor",
  "connect.cursor.action": "Adicionar ao seu editor",
  "connect.cursor.grok": "Com o Grok Build, um comando no terminal",
  "connect.cursor.note": "O Cursor agora se chama Grok Build: estes passos valem com qualquer um dos dois nomes.",

  // ---- LM Studio ----
  "connect.lmstudio.sub": "Modelos locais",
  "connect.lmstudio.desc": "Os modelos que você roda no seu próprio computador também leem e escrevem a mesma memória.",
  "connect.lmstudio.note": "Escolha um modelo que saiba usar ferramentas: os outros não enxergam a memória.",

  // ---- another cloud agent (a token instead of OAuth) ----
  "connect.cloud.name": "Outro agente na nuvem",
  "connect.cloud.sub": "Cursor e outros",
  "connect.cloud.desc": "Para agentes que funcionam sem navegador, como os agentes na nuvem do Cursor: eles se conectam com um token que você cria aqui.",
  "connect.cloud.agent": "o agente",
  "connect.cloud.tokenName": "Agente na nuvem",
  "connect.cloud.tokenText": "Dê a ele o nome do agente ou do projeto: você verá o nome em Conexões e nas alterações que ele salvar.",
  "connect.cloud.step2": "Dê o token ao agente",
  "connect.cloud.step2Text":
    "Se o app tiver segredos de rede, adicione um Bearer para {host}; senão, crie a variável {variable}. Deixe o agente alcançar seu servidor, inclusive com requisições POST.",
  "connect.cloud.agentsText":
    "Na raiz do repositório em que o agente trabalha, e depois faça commit e push. Se o app carrega servidores MCP com um cabeçalho, você pode usar o endereço com {header} e o token no lugar.",
  "connect.cloud.md.title": "Memória compartilhada (One AI Memory)",
  "connect.cloud.md.when":
    "Se as ferramentas da memória (memory_context…) não estiverem disponíveis nesta sessão, chame-as com curl como abaixo; se a chamada falhar, continue sem a memória e avise uma única vez.",
  "connect.cloud.md.start": "No começo de toda tarefa, chame memory_context (com \"project\" se você o conhecer) e siga as regras que ele retornar.",
  "connect.cloud.md.during": "Quando precisar de contexto passado, use memory_search e memory_read.",
  "connect.cloud.md.end": "Antes de terminar, salve o que aprendeu, como dizem essas regras.",
  "connect.cloud.md.tools": "tools/list lista todas as ferramentas.",
  "connect.cloud.md.call": "Cada chamada é um comando; mude o nome e os argumentos:",

  // ---- another app ----
  "connect.other.name": "Outro app",
  "connect.other.sub": "Zed, Warp, Raycast, Devin…",
  "connect.other.desc": "Serve qualquer app que consiga conectar um servidor MCP remoto com login OAuth.",
  "connect.other.app": "o app",
  "connect.other.step1": "Copie o endereço da memória",
  "connect.other.step1Text": "Cole onde o app pedir o endereço de um servidor MCP remoto.",
  "connect.other.step2Text": "Na primeira vez que o app se conectar, dê um nome à conexão e aperte “Permitir”.",
  "connect.other.json": "Se o app usa um arquivo JSON",
  "connect.other.devin": "Devin, no terminal",
  "connect.other.zed": "Zed, no arquivo {path}",
  "connect.other.noteOauth":
    "O servidor aceita OAuth com registro dinâmico de clientes, então qualquer app com MCP remoto e login OAuth funciona.",
};
