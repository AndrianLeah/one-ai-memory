/** Italian texts for the "setup" part of the interface. Keys are prefixed "setup.". */
export const setupIt = {
  // ---- frame
  "setup.documentTitle": "Installazione · One AI Memory",
  "setup.top.duration": "Installazione · circa 3 minuti",
  "setup.top.language": "Lingua dell'interfaccia",
  "setup.newTab": "(si apre in una nuova scheda)",
  "setup.eyebrow": "Passo {n} di 4",

  // ---- the rail on the left
  "setup.rail.title": "Installazione",
  "setup.rail.lede": "Quattro passi, niente da installare sul computer.",
  "setup.rail.steps": "Passi dell'installazione",
  "setup.rail.done": "(fatto)",
  "setup.rail.note": "Ti serve solo un account GitHub. Se ti fermi, riparti da qui la prossima volta.",
  "setup.step1.name": "Collega GitHub",
  "setup.step1.sub": "Un clic, su GitHub",
  "setup.step1.subDone": "App «{name}» creata",
  "setup.step2.name": "Crea la memoria",
  "setup.step2.sub": "Un repository privato, tuo",
  "setup.step2.subDone": "{repo} · 4 file di partenza",
  "setup.step3.name": "Presentati",
  "setup.step3.sub": "Chi sei e le regole per tutti",
  "setup.step4.name": "Collega gli assistenti",
  "setup.step4.sub": "Claude, ChatGPT, Codex…",

  // ---- notices from a redirect (?setup=… / ?signin=…)
  "setup.notice.expired": "La richiesta a GitHub è scaduta: riprova.",
  "setup.notice.failed": "Qualcosa è andato storto mentre parlavo con GitHub: riprova.",
  "setup.notice.denied": "L'account GitHub con cui sei entrato non è quello autorizzato: esci da GitHub ed entra come «{login}».",
  "setup.notice.deniedAny": "L'account GitHub con cui sei entrato non è quello autorizzato a installare la memoria.",
  "setup.notice.signinExpired": "L'accesso è scaduto o è stato aperto da un'altra scheda: riprova.",
  "setup.notice.cancelled": "Hai annullato l'accesso su GitHub.",
  "setup.notice.dismiss": "Chiudi l'avviso",

  // ---- step 1: GitHub
  "setup.github.title": "Collega GitHub",
  "setup.github.lede":
    "Con un clic creo su GitHub un'app privata, solo tua. One AI Memory la usa per leggere e scrivere la memoria e per riconoscerti quando entri.",
  "setup.github.boxTitle": "Un clic su GitHub",
  "setup.github.boxText": "Ti porto su GitHub con tutto già compilato: premi «Create GitHub App» e torni qui da solo.",
  "setup.github.nameHint": "Su GitHub ogni app ha un nome diverso: se ti dice che il nome è già preso, cambialo pure lì. Va bene qualsiasi nome.",
  "setup.github.create": "Crea l'app su GitHub",
  "setup.github.preparing": "Preparo il modulo per GitHub…",
  "setup.github.canDoTitle": "Cosa potrà fare l'app",
  "setup.github.canDoText":
    "Leggere e scrivere solo nel repository che sceglierai al passo 2, e riconoscere il tuo account quando entri. Niente password da copiare, niente token che scadono.",
  "setup.github.owner": "Entri con l'account GitHub «{login}», quello indicato durante il deploy.",
  "setup.github.memoryLang": "La memoria sarà scritta in italiano, nomi dei file compresi: se la vuoi in un'altra lingua, cambiala in alto prima di continuare.",
  "setup.owner.title": "Manca il tuo nome utente GitHub",
  "setup.owner.text": "Solo l'account GitHub indicato durante il deploy può installare la memoria, ma questo Worker non lo conosce ancora. Aggiungilo così:",
  "setup.owner.step1": "Nella dashboard di Cloudflare apri Workers & Pages, poi questo Worker.",
  "setup.owner.step2": "Vai in Settings → Variables and secrets e aggiungi la variabile {name} con il tuo nome utente GitHub.",
  "setup.owner.step3": "Premi Deploy per applicare la modifica, poi torna qui.",
  "setup.owner.recheck": "Ho fatto, ricontrolla",
  "setup.wrongAccount.title": "L'app è finita sull'account sbagliato",
  "setup.wrongAccount.where": "GitHub l'ha creata sull'account «{account}».",
  "setup.wrongAccount.text": "Eliminala, esci da GitHub, rientra come «{login}» e riprova qui sotto.",
  "setup.wrongAccount.textAny": "Eliminala, esci da GitHub, rientra con l'account giusto e riprova qui sotto.",
  "setup.wrongAccount.delete": "Elimina l'app creata per errore",
  "setup.appGone.title": "L'app su GitHub non funziona più",
  "setup.appGone.text": "L'app che avevi creato è stata eliminata, oppure la sua chiave è stata revocata. Creala di nuovo con il pulsante qui sotto.",

  // ---- step 1 bis: sign in
  "setup.signin.title": "Entra con GitHub",
  "setup.signin.lede": "L'app su GitHub è pronta. Ora entra, così so che sei tu e posso preparare la memoria.",
  "setup.signin.boxTitle": "Un altro clic su GitHub",
  "setup.signin.boxText": "Entra con l'account «{login}» e autorizza l'app che hai appena creato: poi torni qui da solo.",
  "setup.signin.boxTextAny": "Entra con il tuo account GitHub e autorizza l'app che hai appena creato: poi torni qui da solo.",
  "setup.signin.button": "Accedi con GitHub per continuare",

  // ---- step 2: the memory repository
  "setup.repo.title": "Dove vive la tua memoria",
  "setup.repo.lede": "La memoria è una cartella di note in un repository GitHub privato. È tua: puoi aprirla, scaricarla o cancellarla quando vuoi.",
  "setup.repo.openGithub": "Apri GitHub",
  "setup.repo.doneTag": "Fatto",
  "setup.repo.create.title": "Crea il repository",
  "setup.repo.create.hint": "GitHub si apre con nome e visibilità già compilati: premi «Create repository». Se hai già un repository privato per la memoria, passa al punto 2.",
  "setup.repo.create.done": "{name} · privato",
  "setup.repo.install.title": "Dai accesso all'app",
  "setup.repo.install.hint":
    "Su GitHub scegli «Only select repositories», spunta il repository della memoria e, se hai usato il pulsante Deploy, la tua copia del progetto (one-ai-memory), per aggiornare con un clic; poi premi «Install».",
  "setup.repo.whatTitle": "Cosa ci metto dentro",
  "setup.repo.whatText":
    "Quattro file di partenza: chi sei e le tue regole, le proposte degli assistenti, le lezioni imparate e il modello per i progetti. Li cambi quando vuoi.",
  "setup.repo.auto": "Appena torni da GitHub vado avanti da solo.",
  "setup.repo.recheck": "Controlla di nuovo",
  "setup.repo.public.title": "La memoria deve essere privata",
  "setup.repo.public.text.one": "L'app ha accesso a {n} repository, ma è pubblico: la memoria non può stare dove chiunque può leggerla.",
  "setup.repo.public.text.other": "L'app ha accesso a {n} repository, ma sono tutti pubblici: la memoria non può stare dove chiunque può leggerla.",
  "setup.repo.public.fix":
    "Rendi privato il repository su GitHub (Settings → General → Danger Zone → Change visibility → Private), oppure {create} e dai accesso all'app solo a quello. Poi premi «Controlla di nuovo».",
  "setup.repo.public.create": "creane uno nuovo privato",
  "setup.repo.noRepo.title": "Nessun repository selezionato",
  "setup.repo.noRepo.text":
    "Hai installato l'app senza darle accesso a un repository. Riapri GitHub, scegli «Only select repositories» e spunta quello della memoria e, se hai usato il pulsante Deploy, la tua copia del progetto (one-ai-memory), per aggiornare con un clic.",
  "setup.repo.allRepos.title": "L'app vede tutti i tuoi repository",
  "setup.repo.allRepos.text":
    "Hai installato l'app con «All repositories». Per sicurezza deve vedere solo il repository della memoria e, se hai usato il pulsante Deploy, la tua copia del progetto: ecco come fare.",
  "setup.repo.allRepos.step1": "{open} su GitHub.",
  "setup.repo.allRepos.open": "Apri le impostazioni dell'app",
  "setup.repo.allRepos.step2":
    "Scegli «Only select repositories» e spunta il repository della memoria e, se hai usato il pulsante Deploy, la tua copia del progetto (one-ai-memory), per aggiornare con un clic.",
  "setup.repo.allRepos.step3": "Premi «Save», poi torna qui e premi «Controlla di nuovo».",
  "setup.repo.wrongInstall.title": "App installata sull'account sbagliato",
  "setup.repo.wrongInstall.text": "L'app è stata installata su un account diverso da «{login}». Riapri GitHub e installala sul tuo account personale, sul repository della memoria.",
  "setup.repo.wrongInstall.textAny": "L'app è stata installata su un account diverso dal tuo. Riapri GitHub e installala sul tuo account personale, sul repository della memoria.",
  "setup.repo.checkFailed.title": "GitHub non ha risposto",
  "setup.repo.checkFailed.text":
    "Non sono riuscito a controllare tutti i repository che l'app vede, quindi non ho ancora scelto la memoria: uno potrebbe essere la tua copia del progetto. Tra poco premi «Controlla di nuovo».",
  "setup.repo.tooMany.title": "L'app vede troppi repository",
  "setup.repo.tooMany.text":
    "Ne guardo al massimo 8 per distinguere la memoria dalla tua copia del progetto. Su GitHub lascia all'app solo il repository della memoria e, se hai usato il pulsante Deploy, la tua copia del progetto, poi premi «Controlla di nuovo».",
  "setup.repo.choose.title": "Quale repository è la memoria?",
  "setup.repo.choose.text": "L'app vede più repository privati: scegli quello in cui tenere la memoria.",
  "setup.repo.choose.button": "Usa questo repository",
  "setup.repo.choose.public.one": "Ho escluso {n} repository pubblico: la memoria deve essere privata.",
  "setup.repo.choose.public.other": "Ho escluso {n} repository pubblici: la memoria deve essere privata.",

  // ---- step 3: introduce yourself
  "setup.profile.title": "Presentati ai tuoi assistenti",
  "setup.profile.lede": "Lo scrivo io nella tua memoria: ogni assistente lo legge all'inizio di ogni conversazione. Puoi cambiarlo quando vuoi.",
  "setup.profile.name": "Come ti chiami",
  "setup.profile.namePlaceholder": "Il tuo nome",
  "setup.profile.answerLanguage": "In che lingua ti rispondono",
  "setup.profile.work": "Di cosa ti occupi",
  "setup.profile.workPlaceholder": "Per esempio: sviluppo app mobili e web",
  "setup.profile.rules": "Regole per tutti gli assistenti",
  "setup.profile.addRule": "Aggiungi una regola tua",
  "setup.profile.newRule": "Scrivi la regola",
  "setup.profile.removeRule": "Togli questa regola",
  "setup.profile.later": "Potrai cambiare tutto da Memoria → {note}.",
  "setup.profile.skip": "Salta",
  "setup.profile.continue": "Continua",

  // ---- written INTO the memory, in the memory's own language (not the interface's)
  "setup.memory.aboutMe": "Chi sono",
  "setup.memory.answerIn": "Rispondi in {language}.",
  "setup.memory.noSensitive": "Non salvare dati sensibili nella memoria.",
  "setup.memory.projectRules": "Prima di proporre codice, leggi le regole del progetto.",
  "setup.memory.concise": "Rispondi in modo conciso: prima la risposta, poi i dettagli.",
  "setup.memory.language.it": "italiano",
  "setup.memory.language.en": "inglese",
  "setup.memory.language.es": "spagnolo",
  "setup.memory.language.fr": "francese",
  "setup.memory.language.de": "tedesco",
  "setup.memory.language.pt": "portoghese",
  "setup.memory.language.ja": "giapponese",
  "setup.memory.language.ko": "coreano",
  "setup.memory.language.zh": "cinese",

  // ---- step 4: connect the assistants
  "setup.connect.title": "Collega i tuoi assistenti",
  "setup.connect.lede":
    "La memoria è pronta. Scegli un assistente e segui le istruzioni: basta farlo una volta per ciascuno, e potrai aggiungerne altri più tardi da Connessioni.",
  "setup.connect.finish": "Fine, apri la memoria",
} as const;
