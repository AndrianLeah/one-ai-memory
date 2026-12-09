/** Italian texts for the "connect" part of the interface. Keys are prefixed "connect.". */
export const connectIt = {
  // ---- page "Collega un assistente" ----
  "connect.title": "Collega un assistente",
  "connect.lede": "Scegli l'app che usi: preparo io il collegamento. A te resta solo da consentire l'accesso ed entrare con GitHub.",
  "connect.back": "Connessioni",
  "connect.backLabel": "Torna a Connessioni",

  // ---- picker ----
  "connect.listLabel": "App da collegare",
  "connect.group.claude": "Claude",
  "connect.group.chatgpt": "ChatGPT",
  "connect.group.gemini": "Gemini",
  "connect.group.copilot": "GitHub Copilot",
  "connect.group.other": "Altre app",
  "connect.effort.click": "Un clic",
  "connect.effort.command": "Un comando",
  "connect.effort.steps": "Qualche passo",
  "connect.placesLabel": "Dove usi {app}",

  // ---- shared pieces of the instructions ----
  "connect.copy": "Copia",
  "connect.copied": "Copiato",
  "connect.copyFailed": "Copia non riuscita: il testo è selezionato, copialo a mano.",
  "connect.newTab": "(si apre in una nuova scheda)",
  "connect.manual": "Preferisci farlo a mano?",
  "connect.open": "Apri {app} con tutto già compilato",
  "connect.openText": "Nome e indirizzo della memoria sono già scritti: premi «{button}».",
  "connect.addTo": "Aggiungi a {app}",
  "connect.signIn": "Entra con GitHub",
  "connect.signInText": "Con l'account GitHub che possiede la memoria.",
  "connect.allowStep": "Consenti l'accesso ed entra con GitHub",
  "connect.consent": "Dai un nome al collegamento, per esempio «{example}», e premi «Consenti».",
  "connect.browserSignIn": "{app} apre il browser: dai un nome al collegamento, per esempio «{example}», premi «Consenti» ed entra con GitHub.",
  "connect.delegateTitle": "Lascia fare a {app}",
  "connect.delegateText": "Incolla questo messaggio in {app}: aggiunge la memoria e ti dice quando entrare con GitHub.",
  "connect.orCommand": "Oppure dai tu il comando nel terminale",
  "connect.orCommands": "Oppure dai tu due comandi nel terminale",
  "connect.orFile": "Oppure scrivilo nel file {path}",
  "connect.address": "L'indirizzo della memoria",

  // ---- the optional custom instruction ----
  "connect.prefs.title": "Facoltativo: una riga nelle tue preferenze",
  "connect.prefs.titleIn": "Facoltativo: una riga in {file}",
  "connect.prefs.instruction":
    "All'inizio di ogni conversazione chiama lo strumento memory_context della mia memoria e segui le regole che restituisce.",

  // ---- the check at the end of every guide ----
  "connect.check.waiting": "In attesa del collegamento…",
  "connect.check.waitingText": "Questa pagina se ne accorge da sola quando {app} si collega.",
  "connect.check.waitingCall": "In attesa della prima chiamata",
  "connect.check.waitingCallText": "Avvia un compito con {app}: questa pagina se ne accorge da sola.",
  "connect.check.connected": "Collegato: {name}",
  "connect.check.called": "Collegato: {name} ha chiamato la memoria",
  "connect.check.connectedText": "Lo trovi in {connections}.",
  "connect.check.connections": "Connessioni",
  "connect.check.stopped": "Non vedo ancora il collegamento",
  "connect.check.stoppedText": "Ho smesso di controllare dopo 10 minuti. Se hai finito i passaggi, controlla di nuovo.",
  "connect.check.again": "Controlla di nuovo",

  // ---- tokens, for agents that work without a browser ----
  "connect.token.title": "Crea un token",
  "connect.token.text": "Il nome è già scritto: lo vedrai in Connessioni e nelle modifiche che salva.",
  "connect.token.nameLabel": "Nome del token",
  "connect.token.create": "Crea il token",
  "connect.token.created": "Token «{name}» creato: lo trovi in Connessioni.",
  "connect.token.failed": "Non ho creato il token: {error}",
  "connect.token.onlyNow": "Il token lo vedi solo ora: copialo adesso.",
  "connect.token.noteLead": "Il token apre la tua memoria a chi lo legge.",
  "connect.token.note":
    "Nell'agente lo leggono l'agente e ciò che esegue: dagli solo l'accesso che serve (Accesso, in Connessioni) e revocalo se hai dubbi.",

  // ---- the AGENTS.md step of the cloud guides ----
  "connect.agents.title": "Aggiungi la memoria ad AGENTS.md",
  "connect.agents.text":
    "Nella radice del repository su cui lavora l'agente, poi fai commit e push: un agente nel cloud legge il repository, non il tuo computer.",
  "connect.agents.message": "Aggiungi questa sezione ad AGENTS.md nella radice di questo repository, poi fai commit e push:",
  "connect.agents.messageShown":
    "Oppure chiedilo all'assistente sul tuo computer: «Aggiungi la sezione qui sopra ad AGENTS.md nella radice di questo repository, poi fai commit e push.»",

  // ---- Claude ----
  "connect.claude.sub": "App e web",
  "connect.claude.desc": "Un collegamento per account: vale sul web, nell'app desktop e sul telefono.",
  "connect.claude.add": "Aggiungi",
  "connect.claude.step2": "Dai un nome al collegamento e premi «Consenti»",
  "connect.claude.step2Text": "Per esempio «Claude lavoro»: lo rivedrai accanto a ogni modifica che fa.",
  "connect.claude.prefs": "Incollala in Claude, in Impostazioni › Profilo: così consulta la memoria anche quando non glielo chiedi.",
  "connect.claude.noteAccounts": "Hai due account Claude? Ripeti con l'altro: ogni account è un collegamento a sé, con il suo nome.",
  "connect.claude.noteCode": "Claude Code, se usi lo stesso account, trova il collegamento da solo.",
  "connect.claude.noteNoForm":
    "Se Claude si apre senza il modulo, il tuo account non può aggiungere un connettore personalizzato: il piano Free ne consente uno solo, e sui piani Team ed Enterprise lo aggiunge un proprietario dell'organizzazione.",

  // ---- Claude Code ----
  "connect.claudeCode.sub": "Nel terminale",
  "connect.claudeCode.desc": "Un comando, e il collegamento vale in tutti i tuoi progetti.",
  "connect.claudeCode.delegate":
    "Aggiungi alla tua configurazione utente il server MCP remoto «memory» all'indirizzo {url}: esegui {command}. Poi installa il plugin di One AI Memory: esegui {marketplace} e {install}. Infine ricordami di scrivere /mcp e scegliere memory per entrare con GitHub, e di riaprire Claude Code.",
  "connect.claudeCode.mcp": "Scrivi {cmd} e scegli memory",
  "connect.claudeCode.mcpText": "Si apre il browser: dai un nome al collegamento, per esempio «Claude Code», premi «Consenti» ed entra con GitHub.",
  "connect.claudeCode.reopen": "Riapri Claude Code",
  "connect.claudeCode.reopenText":
    "Così parte il plugin: a ogni sessione legge le tue regole e il progetto della cartella in cui sei, e dopo un commit salva quello che ha imparato.",
  "connect.claudeCode.then":
    "Poi scrivi {cmd} in Claude Code e scegli memory. Si apre il browser: dai un nome al collegamento, per esempio «Claude Code», premi «Consenti» ed entra con GitHub.",
  "connect.claudeCode.plugin": "Poi aggiungi il plugin, così Claude Code legge la memoria da solo",
  "connect.claudeCode.note": "Hai già collegato Claude con l'account che usi in Claude Code? Allora Claude Code trova il collegamento da solo.",
  "connect.claudeCode.node": "Il plugin richiede Node.js. Con il plugin la riga nelle preferenze non serve.",

  // ---- Claude Code sul web ----
  "connect.claudeCodeWeb.name": "Claude Code sul web",
  "connect.claudeCodeWeb.sub": "Nel cloud",
  "connect.claudeCodeWeb.desc":
    "Le sessioni di Claude Code sul web usano il collegamento di Claude: se l'hai fatto con lo stesso account, basta accenderlo.",
  "connect.claudeCodeWeb.step1": "Collega Claude, se non l'hai già fatto",
  "connect.claudeCodeWeb.step1Text": "Con lo stesso account che usi su claude.ai/code: Claude Code sul web usa quel collegamento.",
  "connect.claudeCodeWeb.step2": "Accendi la memoria nella sessione",
  "connect.claudeCodeWeb.step2Text": "In Claude Code sul web, tra i connettori della sessione, attiva One AI Memory.",
  "connect.claudeCodeWeb.prefs":
    "Nella radice del repository, poi fai commit e push: la sessione nel cloud legge il repository, non il tuo computer.",
  "connect.claudeCodeWeb.note": "Non serve un token: vale il collegamento di Claude fatto con lo stesso account.",

  // ---- ChatGPT ----
  "connect.chatgpt.sub": "Sul sito",
  "connect.chatgpt.desc": "Si collega dal sito di ChatGPT, con qualche passo in più.",
  "connect.chatgpt.action": "Apri ChatGPT",
  "connect.chatgpt.step1": "Apri la pagina dei plugin",
  "connect.chatgpt.step1Text": "Sul web, con l'account Business, Enterprise o Edu.",
  "connect.chatgpt.step2": "Premi + e scegli «Add custom MCP server»",
  "connect.chatgpt.step2Text": "Compila il modulo: nome «One AI Memory», autenticazione OAuth e questo indirizzo.",
  "connect.chatgpt.step3": "Premi «Create» e installa il plugin",
  "connect.chatgpt.step3Text":
    "Accetta l'avviso. Poi dai un nome al collegamento, per esempio «ChatGPT», premi «Consenti» ed entra con GitHub.",
  "connect.chatgpt.prefs":
    "Incollala in ChatGPT, in Impostazioni › Personalizzazione › Istruzioni personalizzate: così consulta la memoria anche quando non glielo chiedi.",
  "connect.chatgpt.notePlans": "Lettura e scrittura complete solo con i piani Business, Enterprise ed Edu: con Pro, ChatGPT può solo leggere.",
  "connect.chatgpt.noteWeb": "Funziona sul web, non nell'app per telefono.",

  // ---- Codex ----
  "connect.codex.sub": "Terminale e app",
  "connect.codex.desc": "Terminale, estensione per l'editor e app ChatGPT usano la stessa configurazione: basta una volta.",
  "connect.codex.delegate":
    "Aggiungi alla tua configurazione utente il server MCP remoto «memory» all'indirizzo {url}: esegui {command} e poi {login}. Dimmi quando devo entrare con GitHub.",
  "connect.codex.prefs": "Incollala nel file {file}: così Codex consulta la memoria anche quando non glielo chiedi.",

  // ---- Codex cloud ----
  "connect.codexCloud.sub": "Nel cloud",
  "connect.codexCloud.desc":
    "Gli agenti di Codex nel cloud usano un token: lo crei qui, lo metti nell'ambiente e aggiungi la memoria ad AGENTS.md.",
  "connect.codexCloud.step2": "Aggiungi il segreto all'ambiente",
  "connect.codexCloud.step2Text":
    "Nell'ambiente di Codex cloud aggiungi un «HTTP secret»: come Key {variable}, come valore il token, e {host} in «Allowed domains».",

  // ---- Gemini CLI · Antigravity ----
  "connect.gemini.sub": "Sul tuo computer",
  "connect.gemini.desc": "Gemini CLI si collega con un comando, Antigravity con una voce nel suo file di configurazione.",
  "connect.gemini.agent": "Gemini CLI o Antigravity",
  "connect.gemini.delegate":
    "Aggiungi alla tua configurazione utente il server MCP remoto «memory» all'indirizzo {url}: in Gemini CLI esegui {command}, in Antigravity aggiungilo al file {file} con la chiave serverUrl. Poi dimmi come entrare con GitHub.",
  "connect.gemini.signIn": "In Gemini CLI scrivi {cmd}, in Antigravity segui il suo invito: dai un nome al collegamento, premi «Consenti» ed entra con GitHub.",
  "connect.gemini.prefs": "Incollala nel file {file}: così consulta la memoria anche quando non glielo chiedi.",
  "connect.gemini.then": "Poi, dentro Gemini CLI, scrivi {cmd} ed entra con GitHub.",
  "connect.gemini.file": "Per Antigravity, nel file {path}",
  "connect.gemini.note": "Google ha spostato i piani personali da Gemini CLI ad Antigravity.",

  // ---- Antigravity, agenti remoti ----
  "connect.antigravityCloud.name": "Antigravity, agenti remoti",
  "connect.antigravityCloud.sub": "Nel cloud",
  "connect.antigravityCloud.desc":
    "Gli agenti remoti di Antigravity usano un token: lo crei qui, lo metti nei segreti di rete del progetto e aggiungi la memoria ad AGENTS.md.",
  "connect.antigravityCloud.step2": "Aggiungi il segreto di rete",
  "connect.antigravityCloud.step2Text":
    "In Antigravity: Project Settings › Environment › Network secrets › Add secret. Tipo «Bearer token», host {host}, come valore il token.",

  // ---- GitHub Copilot ----
  "connect.copilot.prefsTitle": "Facoltativo: una riga nelle istruzioni di Copilot",
  "connect.copilot.prefs": "Incollala nelle istruzioni personalizzate di Copilot: così consulta la memoria anche quando non glielo chiedi.",

  // ---- VS Code ----
  "connect.vscode.sub": "Nell'editor",
  "connect.vscode.desc": "Un clic aggiunge la memoria a GitHub Copilot in VS Code.",
  "connect.vscode.note": "Con Copilot Business o Enterprise potrebbe servire che un amministratore consenta i server MCP.",

  // ---- Copilot CLI ----
  "connect.copilotCli.sub": "Nel terminale",
  "connect.copilotCli.desc": "Copilot nel terminale: un comando, e il collegamento vale in tutti i tuoi progetti.",
  "connect.copilotCli.delegate":
    "Aggiungi alla tua configurazione utente il server MCP remoto «memory» all'indirizzo {url}: esegui {command}. Dimmi quando devo entrare con GitHub.",

  // ---- Copilot cloud agent ----
  "connect.copilotCloud.sub": "Nel cloud",
  "connect.copilotCloud.desc":
    "L'agente di Copilot su GitHub usa un token: lo crei qui, lo salvi tra i segreti del repository e aggiungi il server MCP.",
  "connect.copilotCloud.step2": "Salvalo tra i segreti del repository",
  "connect.copilotCloud.step2Text":
    "Su GitHub, nel repository: Settings › Secrets and variables › Agents › New repository secret. Nome {secret}, come valore il token.",
  "connect.copilotCloud.step3": "Aggiungi il server MCP",
  "connect.copilotCloud.step3Text": "Sempre nel repository: Settings › Copilot › MCP servers. Incolla questa configurazione e salva.",

  // ---- Cursor · Grok Build ----
  "connect.cursor.sub": "Editor di codice",
  "connect.cursor.desc": "Nell'editor basta un clic; nel terminale, con Grok Build, un comando.",
  "connect.cursor.editor": "l'editor",
  "connect.cursor.action": "Aggiungi all'editor",
  "connect.cursor.prefsTitle": "Facoltativo: una riga nelle regole",
  "connect.cursor.prefs": "Incollala in Cursor, in Settings › Rules, tra le regole utente: così consulta la memoria anche quando non glielo chiedi.",
  "connect.cursor.grok": "Con Grok Build, un comando nel terminale",
  "connect.cursor.note": "Cursor ora si chiama Grok Build: queste istruzioni valgono con tutti e due i nomi.",

  // ---- LM Studio ----
  "connect.lmstudio.sub": "Modelli locali",
  "connect.lmstudio.desc": "Anche i modelli che fai girare sul tuo computer leggono e scrivono la stessa memoria.",
  "connect.lmstudio.prefsTitle": "Facoltativo: una riga nel prompt di sistema",
  "connect.lmstudio.prefs": "Incollala nel prompt di sistema del modello: così consulta la memoria anche quando non glielo chiedi.",
  "connect.lmstudio.note": "Scegli un modello che sappia usare gli strumenti (tool use): gli altri non vedono la memoria.",

  // ---- another cloud agent (a token instead of OAuth) ----
  "connect.cloud.name": "Un altro agente nel cloud",
  "connect.cloud.sub": "Cursor e altri",
  "connect.cloud.desc": "Per gli agenti che lavorano senza browser, come gli agenti nel cloud di Cursor: si collegano con un token che crei qui.",
  "connect.cloud.agent": "l'agente",
  "connect.cloud.tokenName": "Agente nel cloud",
  "connect.cloud.tokenText": "Dagli il nome dell'agente o del progetto: lo vedrai in Connessioni e nelle modifiche che salva.",
  "connect.cloud.step2": "Dai il token all'agente",
  "connect.cloud.step2Text":
    "Se l'app ha i segreti di rete, aggiungine uno di tipo Bearer per {host}; altrimenti crea la variabile {variable}. Lascia raggiungere il tuo server, richieste POST comprese.",
  "connect.cloud.agentsText":
    "Nella radice del repository su cui lavora l'agente, poi fai commit e push. Se l'app carica server MCP con un'intestazione, puoi usare invece l'indirizzo con {header} e il token.",
  "connect.cloud.md.title": "Memoria condivisa (One AI Memory)",
  "connect.cloud.md.when":
    "Se gli strumenti della memoria (memory_context…) non ci sono in questa sessione, chiamali con curl come qui sotto; se la chiamata non riesce, continua senza memoria e dillo una volta.",
  "connect.cloud.md.start": "All'inizio di ogni compito chiama memory_context (con \"project\" se lo conosci) e segui le regole che restituisce.",
  "connect.cloud.md.during": "Quando ti serve il contesto passato usa memory_search e memory_read.",
  "connect.cloud.md.end": "Prima di finire salva ciò che hai imparato, come dicono quelle regole.",
  "connect.cloud.md.tools": "tools/list elenca tutti gli strumenti.",
  "connect.cloud.md.call": "Ogni chiamata è un comando; cambia name e arguments:",

  // ---- another app ----
  "connect.other.name": "Un'altra app",
  "connect.other.sub": "Zed, Warp, Raycast, Devin…",
  "connect.other.desc": "Va bene qualsiasi app che sappia collegare un server MCP remoto con accesso OAuth.",
  "connect.other.app": "l'app",
  "connect.other.step1": "Copia l'indirizzo della memoria",
  "connect.other.step1Text": "Incollalo dove l'app chiede l'indirizzo di un server MCP remoto.",
  "connect.other.step2Text": "La prima volta che l'app si collega, dai un nome al collegamento e premi «Consenti».",
  "connect.other.prefs": "Incollala nelle istruzioni personalizzate dell'app: così consulta la memoria anche quando non glielo chiedi.",
  "connect.other.json": "Se l'app usa un file JSON",
  "connect.other.devin": "Devin, nel terminale",
  "connect.other.zed": "Zed, nel file {path}",
  "connect.other.noteOauth":
    "Il server supporta OAuth con registrazione dinamica del client: funziona con qualsiasi app che sappia collegare un server MCP remoto con OAuth.",
} as const;
