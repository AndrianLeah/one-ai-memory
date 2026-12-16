/** French texts for the "connect" part of the interface: same keys as connect.it.ts. */
import type { connectIt } from "./connect.it.ts";

export const connectFr: Record<keyof typeof connectIt, string> = {
  // ---- page "Connect an assistant" ----
  "connect.title": "Connecter un assistant",
  "connect.lede": "Choisissez l'app que vous utilisez et je prépare la connexion. Il ne vous reste qu'à autoriser l'accès et à vous connecter avec GitHub.",
  "connect.back": "Connexions",
  "connect.backLabel": "Retour aux Connexions",

  // ---- picker ----
  "connect.listLabel": "Apps à connecter",
  "connect.group.claude": "Claude",
  "connect.group.chatgpt": "ChatGPT",
  "connect.group.gemini": "Gemini",
  "connect.group.copilot": "GitHub Copilot",
  "connect.group.other": "Autres apps",
  "connect.effort.click": "Un clic",
  "connect.effort.command": "Une commande",
  "connect.effort.steps": "Quelques étapes",
  "connect.placesLabel": "Où vous utilisez {app}",

  // ---- shared pieces of the instructions ----
  "connect.copy": "Copier",
  "connect.copied": "Copié",
  "connect.copyFailed": "Copie impossible : le texte est sélectionné, vous pouvez donc le copier vous-même.",
  "connect.newTab": "(s'ouvre dans un nouvel onglet)",
  "connect.manual": "Vous préférez le faire à la main ?",
  "connect.open": "Ouvrir {app} avec tout déjà rempli",
  "connect.openText": "Le nom et l'adresse de la mémoire y sont déjà : appuyez sur « {button} ».",
  "connect.addTo": "Ajouter à {app}",
  "connect.signIn": "Se connecter avec GitHub",
  "connect.signInText": "Avec le compte GitHub qui possède la mémoire.",
  "connect.allowStep": "Autorisez l'accès et connectez-vous avec GitHub",
  "connect.consent": "Donnez un nom à la connexion, par exemple « {example} », et appuyez sur « Autoriser ».",
  "connect.browserSignIn": "{app} ouvre votre navigateur : donnez un nom à la connexion, par exemple « {example} », appuyez sur « Autoriser » et connectez-vous avec GitHub.",
  "connect.delegateTitle": "Laissez {app} s'en charger",
  "connect.delegateText": "Collez ce message dans {app} : il ajoute la mémoire et vous dit quand vous connecter avec GitHub.",
  "connect.orCommand": "Ou lancez la commande vous-même dans le terminal",
  "connect.orCommands": "Ou lancez vous-même les deux commandes dans le terminal",
  "connect.orFile": "Ou ajoutez-la au fichier {path}",
  "connect.address": "L'adresse de la mémoire",

  // ---- the message to paste into a new chat, and the custom instruction it writes ----
  "connect.onboard.title": "Déjà connecté ? Collez ceci dans une nouvelle conversation",
  "connect.onboard.step": "Collez ceci dans une nouvelle conversation",
  "connect.onboard.text": "L'assistant charge votre mémoire, la garde active pour chaque conversation et vous dit ce qu'il sait de vous.",
  "connect.onboard.message":
    "Je viens de te connecter à One AI Memory, ma mémoire partagée entre assistants.\n1. Appelle memory_context maintenant et suis les règles qu'il renvoie.\n2. Rends-le permanent : si tu peux modifier ton fichier d'instructions (CLAUDE.md, AGENTS.md, GEMINI.md…), ajoute cette ligne si elle n'y est pas déjà : « {instruction} » Si tu ne peux pas, dis-moi précisément où la coller dans tes réglages.\n3. Puis dis-moi en une phrase ce que tu sais désormais de moi, pour que je voie que ça marche.",
  "connect.prefs.titleIn": "Facultatif : une ligne dans {file}",
  "connect.prefs.instruction":
    "Au début de chaque conversation, appelle l'outil memory_context de ma mémoire et suis les règles qu'il renvoie.",

  // ---- the check at the end of every guide ----
  "connect.check.waiting": "En attente de la connexion…",
  "connect.check.waitingText": "Cette page remarque toute seule quand {app} se connecte.",
  "connect.check.waitingCall": "En attente du premier appel",
  "connect.check.waitingCallText": "Lancez une tâche avec {app} : cette page le remarque toute seule.",
  "connect.check.connected": "Connecté : {name}",
  "connect.check.called": "Connecté : {name} a appelé la mémoire",
  "connect.check.connectedText": "Elle est dans {connections}.",
  "connect.check.connections": "Connexions",
  "connect.check.stopped": "Je ne vois pas encore la connexion",
  "connect.check.stoppedText": "J'ai arrêté de vérifier au bout de 10 minutes. Si vous avez terminé les étapes, vérifiez de nouveau.",
  "connect.check.again": "Vérifier de nouveau",

  // ---- tokens, for agents that work without a browser ----
  "connect.token.title": "Créer un jeton",
  "connect.token.text": "Son nom est déjà rempli : vous le verrez dans Connexions et dans les modifications qu'il enregistre.",
  "connect.token.nameLabel": "Nom du jeton",
  "connect.token.create": "Créer le jeton",
  "connect.token.created": "Jeton « {name} » créé : il est dans Connexions.",
  "connect.token.failed": "Le jeton n'a pas été créé : {error}",
  "connect.token.onlyNow": "Vous ne voyez le jeton que maintenant : copiez-le.",
  "connect.token.noteLead": "Le jeton ouvre votre mémoire à quiconque le lit.",
  "connect.token.note":
    "Dans l'agent, l'agent et tout ce qu'il exécute peuvent le lire : ne lui donnez que l'accès nécessaire (Accès, dans Connexions) et révoquez-le au moindre doute.",

  // ---- the AGENTS.md step of the cloud guides ----
  "connect.agents.title": "Ajouter la mémoire à AGENTS.md",
  "connect.agents.text":
    "À la racine du dépôt sur lequel travaille l'agent, puis faites un commit et un push : un agent dans le cloud lit le dépôt, pas votre ordinateur.",
  "connect.agents.message": "Ajoute cette section à AGENTS.md à la racine de ce dépôt, puis fais un commit et un push :",
  "connect.agents.messageShown":
    "Ou demandez à l'assistant de votre ordinateur : « Ajoute la section ci-dessus à AGENTS.md à la racine de ce dépôt, puis fais un commit et un push. »",

  // ---- Claude ----
  "connect.claude.sub": "App et web",
  "connect.claude.desc": "Une connexion par compte : elle fonctionne sur le web, dans l'app de bureau et sur votre téléphone.",
  "connect.claude.add": "Add",
  "connect.claude.step2": "Nommez la connexion et appuyez sur « Autoriser »",
  "connect.claude.step2Text": "Par exemple « Claude travail » : vous verrez ce nom à côté de chaque modification qu'elle fait.",
  "connect.claude.noteAccounts": "Deux comptes Claude ? Recommencez avec l'autre : chaque compte est une connexion à part, avec son propre nom.",
  "connect.claude.noteCode": "Claude Code retrouve la connexion tout seul si vous l'utilisez avec le même compte.",
  "connect.claude.noteNoForm":
    "Si Claude s'ouvre sans le formulaire, votre compte ne peut pas ajouter de connecteur personnalisé : l'offre gratuite n'en permet qu'un, et sur les offres Team et Enterprise c'est un propriétaire de l'organisation qui l'ajoute.",

  // ---- Claude Code ----
  "connect.claudeCode.sub": "Dans le terminal",
  "connect.claudeCode.desc": "Une commande, et la connexion fonctionne dans tous vos projets.",
  "connect.claudeCode.delegate":
    "Ajoute le serveur MCP distant « memory » à {url} à ma configuration utilisateur : lance {command}. Installe ensuite le plugin One AI Memory : lance {marketplace} et {install}. Enfin, rappelle-moi de taper /mcp et de choisir memory pour me connecter avec GitHub, et de rouvrir Claude Code.",
  "connect.claudeCode.mcp": "Tapez {cmd} et choisissez memory",
  "connect.claudeCode.mcpText": "Votre navigateur s'ouvre : donnez un nom à la connexion, par exemple « Claude Code », appuyez sur « Autoriser » et connectez-vous avec GitHub.",
  "connect.claudeCode.reopen": "Rouvrez Claude Code",
  "connect.claudeCode.reopenText":
    "Pour que le plugin démarre : à chaque session, il lit vos règles et le projet du dossier où vous êtes, et après un commit il enregistre ce qu'il a appris.",
  "connect.claudeCode.then":
    "Tapez ensuite {cmd} dans Claude Code et choisissez memory. Votre navigateur s'ouvre : donnez un nom à la connexion, par exemple « Claude Code », appuyez sur « Autoriser » et connectez-vous avec GitHub.",
  "connect.claudeCode.plugin": "Ajoutez ensuite le plugin, pour que Claude Code lise la mémoire tout seul",
  "connect.claudeCode.note": "Vous avez déjà connecté Claude avec le compte que vous utilisez dans Claude Code ? Alors Claude Code retrouve la connexion tout seul.",
  "connect.claudeCode.node": "Le plugin a besoin de Node.js.",

  // ---- Claude Code on the web ----
  "connect.claudeCodeWeb.name": "Claude Code sur le web",
  "connect.claudeCodeWeb.sub": "Dans le cloud",
  "connect.claudeCodeWeb.desc": "Les sessions Claude Code sur le web utilisent la connexion de Claude : si vous l'avez faite avec le même compte, activez-la simplement.",
  "connect.claudeCodeWeb.step1": "Connectez Claude, si ce n'est pas déjà fait",
  "connect.claudeCodeWeb.step1Text": "Avec le compte que vous utilisez sur claude.ai/code : Claude Code sur le web utilise cette connexion.",
  "connect.claudeCodeWeb.step2": "Activez la mémoire dans la session",
  "connect.claudeCodeWeb.step2Text": "Dans Claude Code sur le web, activez One AI Memory parmi les connecteurs de la session.",
  "connect.claudeCodeWeb.prefs": "À la racine du dépôt, puis faites un commit et un push : la session dans le cloud lit le dépôt, pas votre ordinateur.",
  "connect.claudeCodeWeb.note": "Pas besoin de jeton : elle utilise la connexion Claude faite avec le même compte.",

  // ---- ChatGPT ----
  "connect.chatgpt.sub": "Sur le site web",
  "connect.chatgpt.desc": "Elle se fait depuis le site de ChatGPT, avec quelques étapes de plus.",
  "connect.chatgpt.action": "Ouvrir ChatGPT",
  "connect.chatgpt.step1": "Ouvrez la page des plugins",
  "connect.chatgpt.step1Text": "Sur le web, avec un compte Business, Enterprise ou Edu.",
  "connect.chatgpt.step2": "Appuyez sur + et choisissez « Add custom MCP server »",
  "connect.chatgpt.step2Text": "Remplissez le formulaire : nom « One AI Memory », authentification OAuth et cette adresse.",
  "connect.chatgpt.step3": "Appuyez sur « Create » et installez le plugin",
  "connect.chatgpt.step3Text": "Acceptez l'avertissement. Puis donnez un nom à la connexion, par exemple « ChatGPT », appuyez sur « Autoriser » et connectez-vous avec GitHub.",
  "connect.chatgpt.notePlans": "L'accès complet en lecture et écriture demande une offre Business, Enterprise ou Edu : avec Pro, ChatGPT ne peut que lire.",
  "connect.chatgpt.noteWeb": "Cela ne fonctionne que sur le web, pas dans l'app mobile.",

  // ---- Codex ----
  "connect.codex.sub": "Terminal et app",
  "connect.codex.desc": "Le terminal, l'extension d'éditeur et l'app ChatGPT partagent une seule configuration : faites-la une fois.",
  "connect.codex.delegate":
    "Ajoute le serveur MCP distant « memory » à {url} à ma configuration utilisateur : lance {command}, puis {login}. Dis-moi quand je dois me connecter avec GitHub.",

  // ---- Codex cloud ----
  "connect.codexCloud.sub": "Dans le cloud",
  "connect.codexCloud.desc": "Les agents Codex dans le cloud utilisent un jeton : vous le créez ici, le mettez dans l'environnement et ajoutez la mémoire à AGENTS.md.",
  "connect.codexCloud.step2": "Ajoutez le secret à l'environnement",
  "connect.codexCloud.step2Text":
    "Dans l'environnement cloud de Codex, ajoutez un « HTTP secret » : {variable} comme Key, le jeton comme valeur, et {host} sous « Allowed domains ».",

  // ---- Gemini CLI · Antigravity ----
  "connect.gemini.sub": "Sur votre ordinateur",
  "connect.gemini.desc": "Gemini CLI se connecte avec une commande, Antigravity avec une entrée dans son fichier de configuration.",
  "connect.gemini.agent": "Gemini CLI ou Antigravity",
  "connect.gemini.delegate":
    "Ajoute le serveur MCP distant « memory » à {url} à ma configuration utilisateur : dans Gemini CLI, lance {command} ; dans Antigravity, ajoute-le à {file} sous la clé serverUrl. Puis dis-moi comment me connecter avec GitHub.",
  "connect.gemini.signIn": "Dans Gemini CLI, tapez {cmd}, dans Antigravity suivez son invite : donnez un nom à la connexion, appuyez sur « Autoriser » et connectez-vous avec GitHub.",
  "connect.gemini.then": "Ensuite, dans Gemini CLI, tapez {cmd} et connectez-vous avec GitHub.",
  "connect.gemini.file": "Pour Antigravity, dans le fichier {path}",
  "connect.gemini.note": "Google a fait passer les offres personnelles de Gemini CLI à Antigravity.",

  // ---- Antigravity remote agents ----
  "connect.antigravityCloud.name": "Agents distants Antigravity",
  "connect.antigravityCloud.sub": "Dans le cloud",
  "connect.antigravityCloud.desc":
    "Les agents distants d'Antigravity utilisent un jeton : vous le créez ici, le mettez dans les secrets réseau du projet et ajoutez la mémoire à AGENTS.md.",
  "connect.antigravityCloud.step2": "Ajoutez le secret réseau",
  "connect.antigravityCloud.step2Text":
    "Dans Antigravity : Project Settings › Environment › Network secrets › Add secret. Type « Bearer token », host {host}, le jeton comme valeur.",

  // ---- VS Code ----
  "connect.vscode.sub": "Dans l'éditeur",
  "connect.vscode.desc": "Un clic ajoute la mémoire à GitHub Copilot dans VS Code.",
  "connect.vscode.note": "Avec Copilot Business ou Enterprise, un administrateur devra peut-être d'abord autoriser les serveurs MCP.",

  // ---- Copilot CLI ----
  "connect.copilotCli.sub": "Dans le terminal",
  "connect.copilotCli.desc": "Copilot dans le terminal : une commande, et la connexion fonctionne dans tous vos projets.",
  "connect.copilotCli.delegate":
    "Ajoute le serveur MCP distant « memory » à {url} à ma configuration utilisateur : lance {command}. Dis-moi quand je dois me connecter avec GitHub.",

  // ---- Copilot cloud agent ----
  "connect.copilotCloud.sub": "Dans le cloud",
  "connect.copilotCloud.desc": "L'agent de Copilot sur GitHub utilise un jeton : vous le créez ici, l'enregistrez parmi les secrets du dépôt et ajoutez le serveur MCP.",
  "connect.copilotCloud.step2": "Enregistrez-le parmi les secrets du dépôt",
  "connect.copilotCloud.step2Text":
    "Sur GitHub, dans le dépôt : Settings › Secrets and variables › Agents › New repository secret. Nom {secret}, le jeton comme valeur.",
  "connect.copilotCloud.step3": "Ajoutez le serveur MCP",
  "connect.copilotCloud.step3Text": "Toujours dans le dépôt : Settings › Copilot › MCP servers. Collez cette configuration et enregistrez.",

  // ---- Cursor · Grok Build ----
  "connect.cursor.sub": "Éditeur de code",
  "connect.cursor.desc": "Un clic dans l'éditeur, ou une commande dans le terminal avec Grok Build.",
  "connect.cursor.editor": "l'éditeur",
  "connect.cursor.action": "Ajouter à votre éditeur",
  "connect.cursor.grok": "Avec Grok Build, une commande dans le terminal",
  "connect.cursor.note": "Cursor s'appelle désormais Grok Build : ces étapes fonctionnent sous l'un ou l'autre nom.",

  // ---- LM Studio ----
  "connect.lmstudio.sub": "Modèles locaux",
  "connect.lmstudio.desc": "Les modèles que vous exécutez sur votre propre ordinateur lisent et écrivent aussi la même mémoire.",
  "connect.lmstudio.note": "Choisissez un modèle capable d'utiliser des outils : les autres ne voient pas la mémoire.",

  // ---- another cloud agent (a token instead of OAuth) ----
  "connect.cloud.name": "Un autre agent cloud",
  "connect.cloud.sub": "Cursor et autres",
  "connect.cloud.desc": "Pour les agents qui travaillent sans navigateur, comme les agents cloud de Cursor : ils se connectent avec un jeton que vous créez ici.",
  "connect.cloud.agent": "l'agent",
  "connect.cloud.tokenName": "Agent cloud",
  "connect.cloud.tokenText": "Donnez-lui le nom de l'agent ou du projet : vous verrez ce nom dans Connexions et dans les modifications qu'il enregistre.",
  "connect.cloud.step2": "Donnez le jeton à l'agent",
  "connect.cloud.step2Text":
    "Si l'app a des secrets réseau, ajoutez-en un de type Bearer pour {host} ; sinon, créez la variable {variable}. Laissez l'agent joindre votre serveur, requêtes POST comprises.",
  "connect.cloud.agentsText":
    "À la racine du dépôt sur lequel travaille l'agent, puis faites un commit et un push. Si l'app charge les serveurs MCP avec un en-tête, vous pouvez utiliser l'adresse avec {header} et le jeton à la place.",
  "connect.cloud.md.title": "Mémoire partagée (One AI Memory)",
  "connect.cloud.md.when":
    "Si les outils de la mémoire (memory_context…) ne sont pas disponibles dans cette session, appelle-les avec curl comme ci-dessous ; si l'appel échoue, continue sans la mémoire et dis-le une seule fois.",
  "connect.cloud.md.start": "Au début de chaque tâche, appelle memory_context (avec \"project\" si tu le connais) et suis les règles qu'il renvoie.",
  "connect.cloud.md.during": "Quand tu as besoin du contexte passé, utilise memory_search et memory_read.",
  "connect.cloud.md.end": "Avant de terminer, enregistre ce que tu as appris, comme l'indiquent ces règles.",
  "connect.cloud.md.tools": "tools/list liste tous les outils.",
  "connect.cloud.md.call": "Chaque appel est une commande ; change le nom et les arguments :",

  // ---- another app ----
  "connect.other.name": "Une autre app",
  "connect.other.sub": "Zed, Warp, Raycast, Devin…",
  "connect.other.desc": "Toute app capable de connecter un serveur MCP distant avec une connexion OAuth convient.",
  "connect.other.app": "l'app",
  "connect.other.step1": "Copiez l'adresse de la mémoire",
  "connect.other.step1Text": "Collez-la là où l'app demande l'adresse d'un serveur MCP distant.",
  "connect.other.step2Text": "La première fois que l'app se connecte, donnez un nom à la connexion et appuyez sur « Autoriser ».",
  "connect.other.json": "Si l'app utilise un fichier JSON",
  "connect.other.devin": "Devin, dans le terminal",
  "connect.other.zed": "Zed, dans le fichier {path}",
  "connect.other.noteOauth":
    "Le serveur prend en charge OAuth avec enregistrement dynamique des clients, donc toute app avec MCP distant et connexion OAuth fonctionne.",
};
