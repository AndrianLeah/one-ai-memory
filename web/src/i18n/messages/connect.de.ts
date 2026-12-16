/** German texts for the "connect" part of the interface: same keys as connect.it.ts. */
import type { connectIt } from "./connect.it.ts";

export const connectDe: Record<keyof typeof connectIt, string> = {
  // ---- page "Connect an assistant" ----
  "connect.title": "Assistent verbinden",
  "connect.lede": "Wähle die App, die du benutzt, und ich richte die Verbindung ein. Du musst nur noch den Zugriff erlauben und dich mit GitHub anmelden.",
  "connect.back": "Verbindungen",
  "connect.backLabel": "Zurück zu Verbindungen",

  // ---- picker ----
  "connect.listLabel": "Apps zum Verbinden",
  "connect.group.claude": "Claude",
  "connect.group.chatgpt": "ChatGPT",
  "connect.group.gemini": "Gemini",
  "connect.group.copilot": "GitHub Copilot",
  "connect.group.other": "Andere Apps",
  "connect.effort.click": "Ein Klick",
  "connect.effort.command": "Ein Befehl",
  "connect.effort.steps": "Ein paar Schritte",
  "connect.placesLabel": "Wo du {app} nutzt",

  // ---- shared pieces of the instructions ----
  "connect.copy": "Kopieren",
  "connect.copied": "Kopiert",
  "connect.copyFailed": "Kopieren nicht möglich: Der Text ist markiert, du kannst ihn selbst kopieren.",
  "connect.newTab": "(öffnet in einem neuen Tab)",
  "connect.manual": "Lieber von Hand?",
  "connect.open": "{app} mit allem ausgefüllt öffnen",
  "connect.openText": "Name und Adresse des Gedächtnisses stehen schon drin: Drück „{button}“.",
  "connect.addTo": "Zu {app} hinzufügen",
  "connect.signIn": "Mit GitHub anmelden",
  "connect.signInText": "Mit dem GitHub-Konto, dem das Gedächtnis gehört.",
  "connect.allowStep": "Zugriff erlauben und mit GitHub anmelden",
  "connect.consent": "Gib der Verbindung einen Namen, zum Beispiel „{example}“, und drück „Erlauben“.",
  "connect.browserSignIn": "{app} öffnet deinen Browser: Gib der Verbindung einen Namen, zum Beispiel „{example}“, drück „Erlauben“ und melde dich mit GitHub an.",
  "connect.delegateTitle": "Lass {app} das erledigen",
  "connect.delegateText": "Füge diese Nachricht in {app} ein: Es fügt das Gedächtnis hinzu und sagt dir, wann du dich mit GitHub anmelden sollst.",
  "connect.orCommand": "Oder führe den Befehl selbst im Terminal aus",
  "connect.orCommands": "Oder führe die beiden Befehle selbst im Terminal aus",
  "connect.orFile": "Oder trag es in die Datei {path} ein",
  "connect.address": "Die Adresse des Gedächtnisses",

  // ---- the message to paste into a new chat, and the custom instruction it writes ----
  "connect.onboard.title": "Schon verbunden? Füge das in einen neuen Chat ein",
  "connect.onboard.step": "Füge das in einen neuen Chat ein",
  "connect.onboard.text": "Der Assistent lädt dein Gedächtnis, hält es für jeden Chat aktiv und sagt dir, was er über dich weiß.",
  "connect.onboard.message":
    "Ich habe dich gerade mit One AI Memory verbunden, meinem Gedächtnis, das alle Assistenten teilen.\n1. Ruf jetzt memory_context auf und befolge die Regeln, die es zurückgibt.\n2. Mach es dauerhaft: Wenn du deine eigene Anweisungsdatei bearbeiten kannst (CLAUDE.md, AGENTS.md, GEMINI.md…), füge diese Zeile hinzu, falls sie noch nicht dort steht: „{instruction}“ Wenn du das nicht kannst, sag mir genau, wo ich sie in deinen Einstellungen einfügen soll.\n3. Sag mir dann in einem Satz, was du jetzt über mich weißt, damit ich sehe, dass es funktioniert.",
  "connect.prefs.titleIn": "Optional: eine Zeile in {file}",
  "connect.prefs.instruction":
    "Rufe zu Beginn jedes Gesprächs das Tool memory_context aus meinem Gedächtnis auf und befolge die Regeln, die es zurückgibt.",

  // ---- the check at the end of every guide ----
  "connect.check.waiting": "Warte auf die Verbindung…",
  "connect.check.waitingText": "Diese Seite merkt von selbst, wenn sich {app} verbindet.",
  "connect.check.waitingCall": "Warte auf den ersten Aufruf",
  "connect.check.waitingCallText": "Starte eine Aufgabe mit {app}: Diese Seite merkt es von selbst.",
  "connect.check.connected": "Verbunden: {name}",
  "connect.check.called": "Verbunden: {name} hat das Gedächtnis aufgerufen",
  "connect.check.connectedText": "Sie steht unter {connections}.",
  "connect.check.connections": "Verbindungen",
  "connect.check.stopped": "Ich sehe die Verbindung noch nicht",
  "connect.check.stoppedText": "Ich habe nach 10 Minuten aufgehört zu prüfen. Wenn du die Schritte abgeschlossen hast, prüfe erneut.",
  "connect.check.again": "Erneut prüfen",

  // ---- tokens, for agents that work without a browser ----
  "connect.token.title": "Token erstellen",
  "connect.token.text": "Sein Name ist schon ausgefüllt: Du siehst ihn unter Verbindungen und in den Änderungen, die es speichert.",
  "connect.token.nameLabel": "Name des Tokens",
  "connect.token.create": "Token erstellen",
  "connect.token.created": "Token „{name}“ erstellt: Es steht unter Verbindungen.",
  "connect.token.failed": "Das Token wurde nicht erstellt: {error}",
  "connect.token.onlyNow": "Du siehst das Token nur jetzt: Kopiere es.",
  "connect.token.noteLead": "Das Token öffnet dein Gedächtnis für jeden, der es liest.",
  "connect.token.note":
    "Im Agenten können der Agent und alles, was er ausführt, es lesen: Gib ihm nur den nötigen Zugriff (Zugriff, unter Verbindungen) und widerrufe es im Zweifel.",

  // ---- the AGENTS.md step of the cloud guides ----
  "connect.agents.title": "Gedächtnis zu AGENTS.md hinzufügen",
  "connect.agents.text":
    "Im Wurzelverzeichnis des Repositorys, an dem der Agent arbeitet, dann committen und pushen: Ein Cloud-Agent liest das Repository, nicht deinen Computer.",
  "connect.agents.message": "Füge diesen Abschnitt zu AGENTS.md im Wurzelverzeichnis dieses Repositorys hinzu, dann committe und pushe:",
  "connect.agents.messageShown":
    "Oder bitte den Assistenten auf deinem Computer: „Füge den Abschnitt oben zu AGENTS.md im Wurzelverzeichnis dieses Repositorys hinzu, dann committe und pushe.“",

  // ---- Claude ----
  "connect.claude.sub": "App und Web",
  "connect.claude.desc": "Eine Verbindung pro Konto: Sie funktioniert im Web, in der Desktop-App und auf dem Handy.",
  "connect.claude.add": "Add",
  "connect.claude.step2": "Benenne die Verbindung und drück „Erlauben“",
  "connect.claude.step2Text": "Zum Beispiel „Claude Arbeit“: Diesen Namen siehst du neben jeder Änderung, die sie macht.",
  "connect.claude.noteAccounts": "Zwei Claude-Konten? Wiederhole es mit dem anderen: Jedes Konto ist eine eigene Verbindung mit eigenem Namen.",
  "connect.claude.noteCode": "Claude Code findet die Verbindung von selbst, wenn du es mit demselben Konto benutzt.",
  "connect.claude.noteNoForm":
    "Öffnet sich Claude ohne das Formular, kann dein Konto keinen eigenen Connector hinzufügen: Der Gratis-Tarif erlaubt nur einen, und in Team- und Enterprise-Tarifen fügt ihn ein Organisationsinhaber hinzu.",

  // ---- Claude Code ----
  "connect.claudeCode.sub": "Im Terminal",
  "connect.claudeCode.desc": "Ein Befehl, und die Verbindung funktioniert in allen deinen Projekten.",
  "connect.claudeCode.delegate":
    "Füge den Remote-MCP-Server „memory“ unter {url} zu meiner Benutzerkonfiguration hinzu: Führe {command} aus. Installiere dann das Plugin One AI Memory: Führe {marketplace} und {install} aus. Erinnere mich zum Schluss daran, /mcp einzugeben und memory zu wählen, um mich mit GitHub anzumelden, und Claude Code neu zu öffnen.",
  "connect.claudeCode.mcp": "Gib {cmd} ein und wähle memory",
  "connect.claudeCode.mcpText": "Dein Browser öffnet sich: Gib der Verbindung einen Namen, zum Beispiel „Claude Code“, drück „Erlauben“ und melde dich mit GitHub an.",
  "connect.claudeCode.reopen": "Claude Code neu öffnen",
  "connect.claudeCode.reopenText":
    "Damit das Plugin startet: Bei jeder Sitzung liest es deine Regeln und das Projekt des Ordners, in dem du bist, und nach einem Commit speichert es, was es gelernt hat.",
  "connect.claudeCode.then":
    "Gib dann in Claude Code {cmd} ein und wähle memory. Dein Browser öffnet sich: Gib der Verbindung einen Namen, zum Beispiel „Claude Code“, drück „Erlauben“ und melde dich mit GitHub an.",
  "connect.claudeCode.plugin": "Füge dann das Plugin hinzu, damit Claude Code das Gedächtnis von selbst liest",
  "connect.claudeCode.note": "Hast du Claude schon mit dem Konto verbunden, das du in Claude Code nutzt? Dann findet Claude Code die Verbindung von selbst.",
  "connect.claudeCode.node": "Das Plugin braucht Node.js.",

  // ---- Claude Code on the web ----
  "connect.claudeCodeWeb.name": "Claude Code im Web",
  "connect.claudeCodeWeb.sub": "In der Cloud",
  "connect.claudeCodeWeb.desc": "Claude-Code-Sitzungen im Web nutzen die Verbindung von Claude: Hast du sie mit demselben Konto angelegt, schalte sie einfach ein.",
  "connect.claudeCodeWeb.step1": "Verbinde Claude, falls noch nicht geschehen",
  "connect.claudeCodeWeb.step1Text": "Mit dem Konto, das du auf claude.ai/code nutzt: Claude Code im Web verwendet diese Verbindung.",
  "connect.claudeCodeWeb.step2": "Schalte das Gedächtnis in der Sitzung ein",
  "connect.claudeCodeWeb.step2Text": "Schalte in Claude Code im Web One AI Memory unter den Connectors der Sitzung ein.",
  "connect.claudeCodeWeb.prefs": "Im Wurzelverzeichnis des Repositorys, dann committen und pushen: Die Cloud-Sitzung liest das Repository, nicht deinen Computer.",
  "connect.claudeCodeWeb.note": "Kein Token nötig: Sie nutzt die Claude-Verbindung, die mit demselben Konto angelegt wurde.",

  // ---- ChatGPT ----
  "connect.chatgpt.sub": "Auf der Website",
  "connect.chatgpt.desc": "Sie wird über die ChatGPT-Website eingerichtet, mit ein paar Schritten mehr.",
  "connect.chatgpt.action": "ChatGPT öffnen",
  "connect.chatgpt.step1": "Öffne die Plugin-Seite",
  "connect.chatgpt.step1Text": "Im Web, mit einem Business-, Enterprise- oder Edu-Konto.",
  "connect.chatgpt.step2": "Drück + und wähle „Add custom MCP server“",
  "connect.chatgpt.step2Text": "Fülle das Formular aus: Name „One AI Memory“, OAuth-Authentifizierung und diese Adresse.",
  "connect.chatgpt.step3": "Drück „Create“ und installiere das Plugin",
  "connect.chatgpt.step3Text": "Akzeptiere die Warnung. Gib der Verbindung dann einen Namen, zum Beispiel „ChatGPT“, drück „Erlauben“ und melde dich mit GitHub an.",
  "connect.chatgpt.notePlans": "Voller Lese- und Schreibzugriff braucht einen Business-, Enterprise- oder Edu-Tarif: Mit Pro kann ChatGPT nur lesen.",
  "connect.chatgpt.noteWeb": "Sie funktioniert nur im Web, nicht in der mobilen App.",

  // ---- Codex ----
  "connect.codex.sub": "Terminal und App",
  "connect.codex.desc": "Das Terminal, die Editor-Erweiterung und die ChatGPT-App teilen sich eine Konfiguration: Richte sie einmal ein.",
  "connect.codex.delegate":
    "Füge den Remote-MCP-Server „memory“ unter {url} zu meiner Benutzerkonfiguration hinzu: Führe {command} aus, dann {login}. Sag mir, wann ich mich mit GitHub anmelden muss.",

  // ---- Codex cloud ----
  "connect.codexCloud.sub": "In der Cloud",
  "connect.codexCloud.desc": "Codex-Agenten in der Cloud nutzen ein Token: Du erstellst es hier, legst es in die Umgebung und fügst das Gedächtnis zu AGENTS.md hinzu.",
  "connect.codexCloud.step2": "Füge das Secret zur Umgebung hinzu",
  "connect.codexCloud.step2Text":
    "Füge in der Codex-Cloud-Umgebung ein „HTTP secret“ hinzu: {variable} als Key, das Token als Wert und {host} unter „Allowed domains“.",

  // ---- Gemini CLI · Antigravity ----
  "connect.gemini.sub": "Auf deinem Computer",
  "connect.gemini.desc": "Gemini CLI verbindet sich mit einem Befehl, Antigravity mit einem Eintrag in seiner Konfigurationsdatei.",
  "connect.gemini.agent": "Gemini CLI oder Antigravity",
  "connect.gemini.delegate":
    "Füge den Remote-MCP-Server „memory“ unter {url} zu meiner Benutzerkonfiguration hinzu: In Gemini CLI führe {command} aus; in Antigravity trag ihn in {file} unter dem Schlüssel serverUrl ein. Sag mir dann, wie ich mich mit GitHub anmelde.",
  "connect.gemini.signIn": "Gib in Gemini CLI {cmd} ein, folge in Antigravity seiner Aufforderung: Gib der Verbindung einen Namen, drück „Erlauben“ und melde dich mit GitHub an.",
  "connect.gemini.then": "Gib dann in Gemini CLI {cmd} ein und melde dich mit GitHub an.",
  "connect.gemini.file": "Für Antigravity, in der Datei {path}",
  "connect.gemini.note": "Google hat die persönlichen Tarife von Gemini CLI zu Antigravity verlegt.",

  // ---- Antigravity remote agents ----
  "connect.antigravityCloud.name": "Antigravity-Remote-Agenten",
  "connect.antigravityCloud.sub": "In der Cloud",
  "connect.antigravityCloud.desc":
    "Die Remote-Agenten von Antigravity nutzen ein Token: Du erstellst es hier, legst es in die Netzwerk-Secrets des Projekts und fügst das Gedächtnis zu AGENTS.md hinzu.",
  "connect.antigravityCloud.step2": "Füge das Netzwerk-Secret hinzu",
  "connect.antigravityCloud.step2Text":
    "In Antigravity: Project Settings › Environment › Network secrets › Add secret. Type „Bearer token“, Host {host}, das Token als Wert.",

  // ---- VS Code ----
  "connect.vscode.sub": "Im Editor",
  "connect.vscode.desc": "Ein Klick fügt das Gedächtnis zu GitHub Copilot in VS Code hinzu.",
  "connect.vscode.note": "Bei Copilot Business oder Enterprise muss ein Admin MCP-Server womöglich erst erlauben.",

  // ---- Copilot CLI ----
  "connect.copilotCli.sub": "Im Terminal",
  "connect.copilotCli.desc": "Copilot im Terminal: Ein Befehl, und die Verbindung funktioniert in allen deinen Projekten.",
  "connect.copilotCli.delegate":
    "Füge den Remote-MCP-Server „memory“ unter {url} zu meiner Benutzerkonfiguration hinzu: Führe {command} aus. Sag mir, wann ich mich mit GitHub anmelden muss.",

  // ---- Copilot cloud agent ----
  "connect.copilotCloud.sub": "In der Cloud",
  "connect.copilotCloud.desc": "Der Agent von Copilot auf GitHub nutzt ein Token: Du erstellst es hier, speicherst es unter den Secrets des Repositorys und fügst den MCP-Server hinzu.",
  "connect.copilotCloud.step2": "Speichere es unter den Secrets des Repositorys",
  "connect.copilotCloud.step2Text":
    "Auf GitHub, im Repository: Settings › Secrets and variables › Agents › New repository secret. Name {secret}, das Token als Wert.",
  "connect.copilotCloud.step3": "Füge den MCP-Server hinzu",
  "connect.copilotCloud.step3Text": "Weiter im Repository: Settings › Copilot › MCP servers. Füge diese Konfiguration ein und speichere.",

  // ---- Cursor · Grok Build ----
  "connect.cursor.sub": "Code-Editor",
  "connect.cursor.desc": "Ein Klick im Editor, oder ein Befehl im Terminal mit Grok Build.",
  "connect.cursor.editor": "der Editor",
  "connect.cursor.action": "Zu deinem Editor hinzufügen",
  "connect.cursor.grok": "Mit Grok Build, ein Befehl im Terminal",
  "connect.cursor.note": "Cursor heißt jetzt Grok Build: Diese Schritte funktionieren unter beiden Namen.",

  // ---- LM Studio ----
  "connect.lmstudio.sub": "Lokale Modelle",
  "connect.lmstudio.desc": "Auch die Modelle, die du auf deinem eigenen Computer ausführst, lesen und schreiben dasselbe Gedächtnis.",
  "connect.lmstudio.note": "Wähle ein Modell, das Tools nutzen kann: Die anderen sehen das Gedächtnis nicht.",

  // ---- another cloud agent (a token instead of OAuth) ----
  "connect.cloud.name": "Anderer Cloud-Agent",
  "connect.cloud.sub": "Cursor und andere",
  "connect.cloud.desc": "Für Agenten, die ohne Browser arbeiten, wie die Cloud-Agenten von Cursor: Sie verbinden sich mit einem Token, das du hier erstellst.",
  "connect.cloud.agent": "der Agent",
  "connect.cloud.tokenName": "Cloud-Agent",
  "connect.cloud.tokenText": "Benenne es nach dem Agenten oder dem Projekt: Den Namen siehst du unter Verbindungen und in den Änderungen, die er speichert.",
  "connect.cloud.step2": "Gib dem Agenten das Token",
  "connect.cloud.step2Text":
    "Hat die App Netzwerk-Secrets, füge ein Bearer-Secret für {host} hinzu; sonst lege die Variable {variable} an. Lass den Agenten deinen Server erreichen, auch mit POST-Anfragen.",
  "connect.cloud.agentsText":
    "Im Wurzelverzeichnis des Repositorys, an dem der Agent arbeitet, dann committen und pushen. Lädt die App MCP-Server mit einem Header, kannst du stattdessen die Adresse mit {header} und das Token verwenden.",
  "connect.cloud.md.title": "Gemeinsames Gedächtnis (One AI Memory)",
  "connect.cloud.md.when":
    "Wenn die Tools des Gedächtnisses (memory_context…) in dieser Sitzung nicht verfügbar sind, ruf sie wie unten mit curl auf; schlägt der Aufruf fehl, mach ohne das Gedächtnis weiter und sag das einmal.",
  "connect.cloud.md.start": "Rufe zu Beginn jeder Aufgabe memory_context auf (mit \"project\", wenn du es kennst) und befolge die Regeln, die es zurückgibt.",
  "connect.cloud.md.during": "Brauchst du früheren Kontext, nutze memory_search und memory_read.",
  "connect.cloud.md.end": "Speichere vor dem Abschluss, was du gelernt hast, wie diese Regeln es sagen.",
  "connect.cloud.md.tools": "tools/list listet alle Tools auf.",
  "connect.cloud.md.call": "Jeder Aufruf ist ein Befehl; ändere Name und Argumente:",

  // ---- another app ----
  "connect.other.name": "Andere App",
  "connect.other.sub": "Zed, Warp, Raycast, Devin…",
  "connect.other.desc": "Jede App, die einen Remote-MCP-Server mit OAuth-Anmeldung verbinden kann, passt.",
  "connect.other.app": "die App",
  "connect.other.step1": "Kopiere die Adresse des Gedächtnisses",
  "connect.other.step1Text": "Füge sie dort ein, wo die App die Adresse eines Remote-MCP-Servers verlangt.",
  "connect.other.step2Text": "Wenn sich die App zum ersten Mal verbindet, gib der Verbindung einen Namen und drück „Erlauben“.",
  "connect.other.json": "Wenn die App eine JSON-Datei nutzt",
  "connect.other.devin": "Devin, im Terminal",
  "connect.other.zed": "Zed, in der Datei {path}",
  "connect.other.noteOauth":
    "Der Server unterstützt OAuth mit dynamischer Client-Registrierung, daher funktioniert jede App mit Remote-MCP und OAuth-Anmeldung.",
};
