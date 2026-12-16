/** German texts for the "setup" part of the interface: same keys as setup.it.ts. */
import type { setupIt } from "./setup.it.ts";

export const setupDe: Record<keyof typeof setupIt, string> = {
  // ---- frame
  "setup.documentTitle": "Einrichtung · One AI Memory",
  "setup.top.duration": "Einrichtung · etwa 3 Minuten",
  "setup.top.language": "Sprache der Oberfläche",
  "setup.newTab": "(öffnet in einem neuen Tab)",
  "setup.eyebrow": "Schritt {n} von 4",

  // ---- the rail on the left
  "setup.rail.title": "Einrichtung",
  "setup.rail.lede": "Vier Schritte, nichts auf deinem Computer zu installieren.",
  "setup.rail.steps": "Schritte der Einrichtung",
  "setup.rail.done": "(erledigt)",
  "setup.rail.note": "Du brauchst nur ein GitHub-Konto. Wenn du zwischendurch aufhörst, machst du beim nächsten Mal hier weiter.",
  "setup.step1.name": "GitHub verbinden",
  "setup.step1.sub": "Ein Klick, auf GitHub",
  "setup.step1.subDone": "App „{name}“ angelegt",
  "setup.step2.name": "Gedächtnis anlegen",
  "setup.step2.sub": "Ein eigenes privates Repository",
  "setup.step2.subDone": "{repo} · 4 Startdateien",
  "setup.step3.name": "Stell dich vor",
  "setup.step3.sub": "Wer du bist, Regeln für alle",
  "setup.step4.name": "Assistenten verbinden",
  "setup.step4.sub": "Claude, ChatGPT, Codex…",

  // ---- notices from a redirect (?setup=… / ?signin=…)
  "setup.notice.expired": "Die Anfrage an GitHub ist abgelaufen: Versuch es bitte noch einmal.",
  "setup.notice.failed": "Bei der Kommunikation mit GitHub ist etwas schiefgelaufen: Versuch es bitte noch einmal.",
  "setup.notice.denied": "Das GitHub-Konto, mit dem du dich angemeldet hast, ist nicht das erlaubte: Melde dich bei GitHub ab und als „{login}“ wieder an.",
  "setup.notice.deniedAny": "Das GitHub-Konto, mit dem du dich angemeldet hast, darf dieses Gedächtnis nicht einrichten.",
  "setup.notice.signinExpired": "Die Anmeldung ist abgelaufen oder wurde in einem anderen Tab gestartet: Versuch es bitte noch einmal.",
  "setup.notice.cancelled": "Du hast die Anmeldung bei GitHub abgebrochen.",
  "setup.notice.dismiss": "Diesen Hinweis schließen",

  // ---- step 1: GitHub
  "setup.github.title": "GitHub verbinden",
  "setup.github.lede":
    "Mit einem Klick lege ich eine private GitHub-App an, die nur dir gehört. One AI Memory nutzt sie, um dein Gedächtnis zu lesen und zu schreiben und um dich bei der Anmeldung zu erkennen.",
  "setup.github.boxTitle": "Ein Klick auf GitHub",
  "setup.github.boxText": "Ich bringe dich mit allem ausgefüllt zu GitHub: Drück „Create GitHub App“, und du bist gleich wieder hier.",
  "setup.github.nameHint": "Jede App auf GitHub braucht einen eigenen Namen: Sagt GitHub, der Name sei schon vergeben, ändere ihn einfach dort. Jeder Name tut es.",
  "setup.github.create": "App auf GitHub anlegen",
  "setup.github.preparing": "GitHub-Formular wird vorbereitet…",
  "setup.github.canDoTitle": "Was die App können wird",
  "setup.github.canDoText":
    "Nur das Repository lesen und schreiben, das du in Schritt 2 wählst, und dein Konto bei der Anmeldung erkennen. Keine Passwörter zu kopieren, keine Tokens, die ablaufen.",
  "setup.github.owner": "Du meldest dich mit dem GitHub-Konto „{login}“ an, dem, das du beim Deploy angegeben hast.",
  "setup.github.memoryLang": "Dein Gedächtnis wird auf Deutsch geschrieben, auch die Dateinamen. Für eine andere Sprache stell sie oben um, bevor du weitermachst.",
  "setup.owner.title": "Dein GitHub-Benutzername fehlt",
  "setup.owner.text": "Nur das beim Deploy angegebene GitHub-Konto kann das Gedächtnis einrichten, aber dieser Worker kennt es noch nicht. So fügst du es hinzu:",
  "setup.owner.step1": "Öffne im Cloudflare-Dashboard Workers & Pages und dann diesen Worker.",
  "setup.owner.step2": "Geh zu Settings → Variables and secrets und füge die Variable {name} mit deinem GitHub-Benutzernamen hinzu.",
  "setup.owner.step3": "Drück Deploy, um die Änderung zu übernehmen, und komm dann hierher zurück.",
  "setup.owner.recheck": "Erledigt, erneut prüfen",
  "setup.wrongAccount.title": "Die App ist auf dem falschen Konto gelandet",
  "setup.wrongAccount.where": "GitHub hat sie unter dem Konto „{account}“ angelegt.",
  "setup.wrongAccount.text": "Lösche sie, melde dich bei GitHub ab, als „{login}“ wieder an und versuch es unten noch einmal.",
  "setup.wrongAccount.textAny": "Lösche sie, melde dich bei GitHub ab, mit dem richtigen Konto wieder an und versuch es unten noch einmal.",
  "setup.wrongAccount.delete": "Versehentlich angelegte App löschen",
  "setup.appGone.title": "Die App auf GitHub funktioniert nicht mehr",
  "setup.appGone.text": "Die App, die du zuvor angelegt hast, wurde gelöscht, oder ihr Schlüssel wurde widerrufen. Leg sie mit dem Knopf unten neu an.",

  // ---- step 1 bis: sign in
  "setup.signin.title": "Mit GitHub anmelden",
  "setup.signin.lede": "Deine GitHub-App ist bereit. Melde dich jetzt an, damit ich weiß, dass du es bist, und dein Gedächtnis vorbereiten kann.",
  "setup.signin.boxTitle": "Noch ein Klick auf GitHub",
  "setup.signin.boxText": "Melde dich als „{login}“ an und autorisiere die App, die du gerade angelegt hast: Du bist gleich wieder hier.",
  "setup.signin.boxTextAny": "Melde dich mit deinem GitHub-Konto an und autorisiere die App, die du gerade angelegt hast: Du bist gleich wieder hier.",
  "setup.signin.button": "Mit GitHub anmelden und weitermachen",

  // ---- step 2: the memory repository
  "setup.repo.title": "Wo dein Gedächtnis liegt",
  "setup.repo.lede": "Dein Gedächtnis ist ein Ordner mit Notizen in einem privaten GitHub-Repository. Es gehört dir: Öffne, lade herunter oder lösche es, wann du willst.",
  "setup.repo.openGithub": "GitHub öffnen",
  "setup.repo.doneTag": "Erledigt",
  "setup.repo.create.title": "Repository anlegen",
  "setup.repo.create.hint":
    "GitHub öffnet sich mit Name und Sichtbarkeit schon ausgefüllt: Drück „Create repository“. Hast du schon ein privates Repository für das Gedächtnis? Dann weiter mit Schritt 2.",
  "setup.repo.create.done": "{name} · privat",
  "setup.repo.install.title": "Der App Zugriff geben",
  "setup.repo.install.hint":
    "Wähle auf GitHub „Only select repositories“, hake das Repository des Gedächtnisses an und, wenn du den Deploy-Button benutzt hast, deine Kopie des Projekts (one-ai-memory), damit du mit einem Klick aktualisieren kannst; drück dann „Install“.",
  "setup.repo.whatTitle": "Was ich hineinlege",
  "setup.repo.whatText":
    "Vier Startdateien: wer du bist und deine Regeln, die Vorschläge der Assistenten, Gelerntes und eine Vorlage für Projekte. Ändere sie, wann du willst.",
  "setup.repo.auto": "Sobald du von GitHub zurück bist, übernehme ich.",
  "setup.repo.recheck": "Erneut prüfen",
  "setup.repo.public.title": "Das Gedächtnis muss privat sein",
  "setup.repo.public.text.one": "Die App sieht {n} Repository, aber es ist öffentlich: Dein Gedächtnis kann nicht dort liegen, wo es jeder lesen kann.",
  "setup.repo.public.text.other": "Die App sieht {n} Repositorys, aber alle sind öffentlich: Dein Gedächtnis kann nicht dort liegen, wo es jeder lesen kann.",
  "setup.repo.public.fix":
    "Stell das Repository auf GitHub auf privat (Settings → General → Danger Zone → Change visibility → Private), oder {create} und gib der App nur darauf Zugriff. Drück dann „Erneut prüfen“.",
  "setup.repo.public.create": "leg ein neues privates an",
  "setup.repo.noRepo.title": "Kein Repository ausgewählt",
  "setup.repo.noRepo.text":
    "Du hast die App installiert, ohne ihr Zugriff auf ein Repository zu geben. Öffne GitHub noch einmal, wähle „Only select repositories“ und hake das Repository des Gedächtnisses an und, wenn du den Deploy-Button benutzt hast, deine Kopie des Projekts (one-ai-memory), um mit einem Klick zu aktualisieren.",
  "setup.repo.allRepos.title": "Die App sieht alle deine Repositorys",
  "setup.repo.allRepos.text":
    "Du hast die App mit „All repositories“ installiert. Sicherheitshalber sollte sie nur das Repository des Gedächtnisses sehen und, wenn du den Deploy-Button benutzt hast, deine Kopie des Projekts. So geht es:",
  "setup.repo.allRepos.step1": "{open} auf GitHub.",
  "setup.repo.allRepos.open": "Öffne die Einstellungen der App",
  "setup.repo.allRepos.step2":
    "Wähle „Only select repositories“ und hake das Repository des Gedächtnisses an und, wenn du den Deploy-Button benutzt hast, deine Kopie des Projekts (one-ai-memory), um mit einem Klick zu aktualisieren.",
  "setup.repo.allRepos.step3": "Drück „Save“, komm dann hierher zurück und drück „Erneut prüfen“.",
  "setup.repo.wrongInstall.title": "App auf dem falschen Konto installiert",
  "setup.repo.wrongInstall.text": "Die App wurde auf einem anderen Konto als „{login}“ installiert. Öffne GitHub noch einmal und installiere sie auf deinem persönlichen Konto, mit dem Repository des Gedächtnisses.",
  "setup.repo.wrongInstall.textAny": "Die App wurde auf einem fremden Konto installiert. Öffne GitHub noch einmal und installiere sie auf deinem persönlichen Konto, mit dem Repository des Gedächtnisses.",
  "setup.repo.checkFailed.title": "GitHub hat nicht geantwortet",
  "setup.repo.checkFailed.text":
    "Ich konnte nicht alle Repositorys prüfen, die die App sieht, und habe das Gedächtnis darum noch nicht gewählt: Eines davon könnte deine Kopie des Projekts sein. Drück gleich „Erneut prüfen“.",
  "setup.repo.tooMany.title": "Die App sieht zu viele Repositorys",
  "setup.repo.tooMany.text":
    "Ich schaue mir höchstens 8 an, um das Gedächtnis von deiner Kopie des Projekts zu unterscheiden. Lass der App auf GitHub nur das Repository des Gedächtnisses und, wenn du den Deploy-Button benutzt hast, deine Kopie des Projekts, und drück dann „Erneut prüfen“.",
  "setup.repo.choose.title": "Welches Repository ist das Gedächtnis?",
  "setup.repo.choose.text": "Die App sieht mehr als ein privates Repository: Wähle das, in dem dein Gedächtnis liegen soll.",
  "setup.repo.choose.button": "Dieses Repository verwenden",
  "setup.repo.choose.public.one": "Ich habe {n} öffentliches Repository ausgelassen: Das Gedächtnis muss privat sein.",
  "setup.repo.choose.public.other": "Ich habe {n} öffentliche Repositorys ausgelassen: Das Gedächtnis muss privat sein.",

  // ---- step 3: introduce yourself
  "setup.profile.title": "Stell dich deinen Assistenten vor",
  "setup.profile.lede": "Ich schreibe das in dein Gedächtnis: Jeder Assistent liest es zu Beginn jedes Gesprächs. Du kannst es ändern, wann du willst.",
  "setup.profile.name": "Dein Name",
  "setup.profile.namePlaceholder": "Wie sollen sie dich nennen?",
  "setup.profile.answerLanguage": "Sprache ihrer Antworten",
  "setup.profile.work": "Was du machst",
  "setup.profile.workPlaceholder": "Zum Beispiel: Ich entwickle mobile und Web-Apps",
  "setup.profile.rules": "Regeln für jeden Assistenten",
  "setup.profile.addRule": "Eigene Regel hinzufügen",
  "setup.profile.newRule": "Schreib die Regel",
  "setup.profile.removeRule": "Diese Regel entfernen",
  "setup.profile.later": "Du kannst alles später unter Gedächtnis → {note} ändern.",
  "setup.profile.skip": "Überspringen",
  "setup.profile.continue": "Weiter",

  // ---- written INTO the memory, in the memory's own language (not the interface's)
  "setup.memory.aboutMe": "Über mich",
  "setup.memory.answerIn": "Antworte auf {language}.",
  "setup.memory.noSensitive": "Speichere keine sensiblen Daten im Gedächtnis.",
  "setup.memory.projectRules": "Lies vor Codevorschlägen die Regeln des Projekts.",
  "setup.memory.concise": "Fass dich kurz: erst die Antwort, dann die Einzelheiten.",
  "setup.memory.language.it": "Italienisch",
  "setup.memory.language.en": "Englisch",
  "setup.memory.language.es": "Spanisch",
  "setup.memory.language.fr": "Französisch",
  "setup.memory.language.de": "Deutsch",
  "setup.memory.language.pt": "Portugiesisch",
  "setup.memory.language.ja": "Japanisch",
  "setup.memory.language.ko": "Koreanisch",
  "setup.memory.language.zh": "Chinesisch",

  // ---- step 4: connect the assistants
  "setup.connect.title": "Verbinde deine Assistenten",
  "setup.connect.lede":
    "Dein Gedächtnis ist bereit. Wähle einen Assistenten und folge den Schritten: Einmal pro Assistent genügt, und weitere kannst du später unter Verbindungen hinzufügen.",
  "setup.connect.finish": "Fertig, mein Gedächtnis öffnen",
};
