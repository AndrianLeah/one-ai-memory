/** Italian texts for the "connect" part of the interface. Keys are prefixed "connect.". */
export const connectIt = {
  // ---- page "Collega un assistente" ----
  "connect.title": "Collega un assistente",
  "connect.lede": "Scegli l'app che usi: preparo io il collegamento. A te resta solo da consentire l'accesso ed entrare con GitHub.",
  "connect.back": "Connessioni",
  "connect.backLabel": "Torna a Connessioni",

  // ---- picker ----
  "connect.listLabel": "App da collegare",
  "connect.group.click": "Un clic",
  "connect.group.command": "Un comando",
  "connect.group.steps": "Qualche passo",

  // ---- shared pieces of the instructions ----
  "connect.copy": "Copia",
  "connect.copied": "Copiato",
  "connect.copyFailed": "Copia non riuscita: il testo è selezionato, copialo a mano.",
  "connect.newTab": "(si apre in una nuova scheda)",
  "connect.manual": "Preferisci farlo a mano?",
  "connect.readyIn2": "Pronto in due passaggi",
  "connect.readyIn3": "Pronto in tre passaggi",
  "connect.readyIn5": "Pronto in cinque passaggi",
  "connect.addTo": "Aggiungi a {app}",
  "connect.prefilled": "Si apre {app} con il server «memory» già configurato.",
  "connect.prefilledStep": "Nome e indirizzo sono già scritti: non devi copiare niente.",
  "connect.signIn": "Entra con GitHub",
  "connect.allowStep": "Consenti l'accesso ed entra con GitHub",
  "connect.consent": "Dai un nome al collegamento, per esempio «{example}», e premi «Consenti».",
  "connect.firstTime": "La prima volta {app} apre il browser: dai un nome al collegamento, per esempio «{example}», premi «Consenti» ed entra con GitHub.",
  "connect.delegateTitle": "Lascia fare a {app}",
  "connect.delegateText": "Incolla questo messaggio in {app}: si configura da solo e poi ti chiede di entrare con GitHub.",
  "connect.orCommand": "Oppure dai tu il comando nel terminale",
  "connect.orCommands": "Oppure dai tu due comandi nel terminale",
  "connect.orFile": "Oppure scrivilo nel file {path}",

  // ---- the optional custom instruction ----
  "connect.prefs.title": "Una riga nelle preferenze (facoltativa)",
  "connect.prefs.text":
    "Incollala nelle istruzioni personalizzate dell'app, o nel file di istruzioni degli assistenti nel terminale (CLAUDE.md, AGENTS.md, GEMINI.md): così l'assistente consulta la memoria anche quando non glielo chiedi.",
  "connect.prefs.instruction":
    "All'inizio di ogni conversazione chiama lo strumento memory_context della mia memoria e segui le regole che restituisce.",

  // ---- Claude ----
  "connect.claude.sub": "Web, app desktop e telefono",
  "connect.claude.desc": "Un collegamento per account: vale sul web, nell'app desktop e sul telefono.",
  "connect.claude.actionText": "Si apre Claude con nome e indirizzo già compilati.",
  "connect.claude.step1": "Premi «Aggiungi» in Claude",
  "connect.claude.step2": "Dai un nome al collegamento e premi «Consenti»",
  "connect.claude.step2Text": "Per esempio «Claude lavoro». Lo rivedrai in ogni modifica che fa.",
  "connect.claude.step3Text": "Fatto: Claude legge e scrive la tua memoria, e il collegamento compare in Connessioni.",
  "connect.claude.noteAccounts": "Hai due account Claude? Ripeti con l'altro: ogni account è un collegamento a sé, con il suo nome.",
  "connect.claude.noteCode": "Claude Code, se usi lo stesso account, trova il collegamento da solo.",
  "connect.claude.noteNoForm": "Se Claude si apre senza il modulo, il tuo account non può aggiungere un connettore personalizzato: il piano Free ne consente uno solo, e sui piani Team ed Enterprise lo aggiunge un proprietario dell'organizzazione.",

  // ---- Cursor · Grok Build ----
  "connect.cursor.sub": "Editor di codice",
  "connect.cursor.desc": "Nell'editor basta un clic; nel terminale, con Grok Build, un comando.",
  "connect.cursor.actionText": "Si apre l'editor con il server «memory» già configurato.",
  "connect.cursor.action": "Aggiungi all'editor",
  "connect.cursor.step1": "Conferma l'installazione nell'editor",
  "connect.cursor.step1Text": "Nome e indirizzo sono già scritti: premi «Install».",
  "connect.cursor.delegate":
    "Aggiungi alla tua configurazione utente il server MCP remoto «memory» all'indirizzo {url}: esegui {command}. Dimmi quando devo entrare con GitHub.",
  "connect.cursor.note": "Cursor ora si chiama Grok Build: queste istruzioni valgono con tutti e due i nomi.",

  // ---- VS Code ----
  "connect.vscode.sub": "Con GitHub Copilot",
  "connect.vscode.desc": "Un clic aggiunge la memoria a GitHub Copilot in VS Code; per Copilot CLI basta un comando.",
  "connect.vscode.step1": "Premi «Install» in VS Code",
  "connect.vscode.cli": "Per Copilot CLI, un comando nel terminale",
  "connect.vscode.note": "Con Copilot Business o Enterprise potrebbe servire che un amministratore consenta i server MCP.",

  // ---- LM Studio ----
  "connect.lmstudio.sub": "Modelli sul tuo computer",
  "connect.lmstudio.desc": "Anche i modelli che fai girare sul tuo computer leggono e scrivono la stessa memoria.",
  "connect.lmstudio.step1": "Conferma l'installazione in LM Studio",
  "connect.lmstudio.note": "Scegli un modello che sappia usare gli strumenti (tool use): gli altri non vedono la memoria.",

  // ---- Claude Code ----
  "connect.claudeCode.sub": "Nel terminale",
  "connect.claudeCode.desc": "Un comando e il collegamento vale in tutti i tuoi progetti.",
  "connect.claudeCode.delegate":
    "Aggiungi alla tua configurazione utente il server MCP remoto «memory» all'indirizzo {url}: esegui {command}. Poi installa il plugin di One AI Memory: esegui {marketplace} e {install}. Infine ricordami di scrivere /mcp e scegliere memory per entrare con GitHub, e di riaprire Claude Code.",
  "connect.claudeCode.then":
    "Poi scrivi {cmd} in Claude Code e scegli memory. Si apre il browser: dai un nome al collegamento, per esempio «Claude Code», premi «Consenti» ed entra con GitHub.",
  "connect.claudeCode.note": "Hai già collegato Claude con l'account che usi in Claude Code? Allora Claude Code trova il collegamento da solo.",
  "connect.claudeCode.plugin": "Poi aggiungi il plugin, così Claude Code legge la memoria da solo",
  "connect.claudeCode.pluginAfter":
    "All'inizio di ogni sessione Claude Code legge le tue regole e il progetto della cartella in cui sei, e dopo un commit si ferma una volta per salvare quello che ha imparato. Con il plugin la riga nelle preferenze non serve. Richiede Node.js.",

  // ---- Codex ----
  "connect.codex.sub": "Terminale, editor e app ChatGPT",
  "connect.codex.desc": "Terminale, estensione per l'editor e app ChatGPT usano la stessa configurazione: basta una volta.",
  "connect.codex.delegate":
    "Aggiungi alla tua configurazione utente il server MCP remoto «memory» all'indirizzo {url}: esegui {command} e poi {login}. Dimmi quando devo entrare con GitHub.",

  // ---- Gemini CLI · Antigravity ----
  "connect.gemini.sub": "Nel terminale",
  "connect.gemini.desc": "Gemini CLI si collega con un comando, Antigravity con una voce nel suo file di configurazione.",
  "connect.gemini.agent": "Gemini CLI o Antigravity",
  "connect.gemini.delegate":
    "Aggiungi alla tua configurazione utente il server MCP remoto «memory» all'indirizzo {url}: in Gemini CLI esegui {command}, in Antigravity aggiungilo al file {file} con la chiave serverUrl. Poi dimmi come entrare con GitHub.",
  "connect.gemini.then": "Poi, dentro Gemini CLI, scrivi {cmd} ed entra con GitHub.",
  "connect.gemini.file": "Per Antigravity, nel file {path}",
  "connect.gemini.note": "Google ha spostato i piani personali da Gemini CLI ad Antigravity.",

  // ---- ChatGPT ----
  "connect.chatgpt.sub": "Piani Business, Enterprise ed Edu",
  "connect.chatgpt.desc": "Si collega dal sito di ChatGPT, con qualche passo in più.",
  "connect.chatgpt.actionText": "Si apre ChatGPT sul web, nella pagina dei plugin.",
  "connect.chatgpt.action": "Apri ChatGPT",
  "connect.chatgpt.step1": "Apri la pagina dei plugin",
  "connect.chatgpt.step2": "Premi + e scegli «Add custom MCP server»",
  "connect.chatgpt.step3": "Compila il modulo",
  "connect.chatgpt.step3Text": "Nome «One AI Memory», autenticazione OAuth e questo indirizzo:",
  "connect.chatgpt.step4": "Accetta l'avviso e premi «Create»",
  "connect.chatgpt.step4Text": "Poi installa il plugin.",
  "connect.chatgpt.notePlans": "Lettura e scrittura complete solo con i piani Business, Enterprise ed Edu: con Pro, ChatGPT può solo leggere.",
  "connect.chatgpt.noteWeb": "Funziona sul web, non nell'app per telefono.",

  // ---- Cloud agents (a token instead of OAuth) ----
  "connect.cloud.name": "Agenti nel cloud",
  "connect.cloud.sub": "Codex cloud, Antigravity e altri",
  "connect.cloud.desc": "Per gli agenti che lavorano senza browser, come Codex cloud e gli agenti remoti di Antigravity: si collegano con un token che crei qui.",
  "connect.cloud.createTitle": "Crea un token",
  "connect.cloud.createText": "Dagli il nome dell'agente o del progetto: lo vedrai in Connessioni e nelle modifiche che salva.",
  "connect.cloud.nameLabel": "Nome del token",
  "connect.cloud.namePlaceholder": "Per esempio: Codex cloud · blog",
  "connect.cloud.create": "Crea il token",
  "connect.cloud.createdTitle": "Token creato: copialo adesso",
  "connect.cloud.createdText": "Lo vedi solo ora. Nell'agente va nella variabile {variable} (passo 1).",
  "connect.cloud.createAnother": "Crea un altro token",
  "connect.cloud.step1": "Metti il token nell'ambiente dell'agente",
  "connect.cloud.step1Text": "Crea la variabile {variable} con il token come valore. Una variabile, non un segreto: Codex cloud toglie i segreti prima che l'agente parta.",
  "connect.cloud.step2": "Lascia raggiungere il tuo server",
  "connect.cloud.step2Text": "Attiva l'accesso a internet dell'agente almeno per {host}, richieste POST comprese.",
  "connect.cloud.agentsLabel": "Poi aggiungi questo ad AGENTS.md, nella cartella del progetto",
  "connect.cloud.noteLead": "Il token apre la tua memoria a chi lo legge.",
  "connect.cloud.note":
    "Nell'agente lo leggono l'agente e ciò che esegue: dagli solo l'accesso che serve (Accesso, in Connessioni) e revocalo se hai dubbi. Un'app che carica server MCP con un'intestazione può usarlo al posto di curl: {header} seguito dal token.",
  "connect.cloud.md.title": "Memoria condivisa (One AI Memory)",
  "connect.cloud.md.when": "Vale solo se la variabile {variable} è impostata.",
  "connect.cloud.md.start": "All'inizio di ogni compito chiama memory_context (con \"project\" se lo conosci) e segui le regole che restituisce.",
  "connect.cloud.md.during": "Quando ti serve il contesto passato usa memory_search e memory_read.",
  "connect.cloud.md.end": "Prima di finire salva ciò che hai imparato, come dicono quelle regole.",
  "connect.cloud.md.tools": "tools/list elenca tutti gli strumenti.",
  "connect.cloud.md.call": "Ogni chiamata è un comando; cambia name e arguments:",

  // ---- another app ----
  "connect.other.name": "Un'altra app",
  "connect.other.sub": "Zed, Warp, Raycast, Devin…",
  "connect.other.desc": "Va bene qualsiasi app che sappia collegare un server MCP remoto con accesso OAuth.",
  "connect.other.cardTitle": "L'indirizzo da aggiungere",
  "connect.other.cardText": "Incollalo dove l'app chiede l'indirizzo di un server MCP remoto.",
  "connect.other.json": "Se l'app usa un file JSON",
  "connect.other.devin": "Devin, nel terminale",
  "connect.other.zed": "Zed, nel file {path}",
  "connect.other.noteFirst": "La prima volta che l'app si collega, dai un nome al collegamento, premi «Consenti» ed entra con GitHub.",
  "connect.other.noteOauth":
    "Il server supporta OAuth con registrazione dinamica del client: funziona con qualsiasi app che sappia collegare un server MCP remoto con OAuth.",
} as const;
