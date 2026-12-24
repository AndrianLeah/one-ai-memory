# Changelog

What changed in each version of One AI Memory. Your server shows these notes in Settings when a new version is out.

<!--
Maintainers: write the next release's notes under "## Unreleased", then run
npm run release -- <version> (see "Releasing" in CONTRIBUTING.md).

- "### English" and "### Italiano": one "- " bullet per change people will notice,
  the same notes in both languages, plain text (the interface shows them as they are).
  At most 50 notes per language and 1000 characters per note: every server refuses
  the whole version list otherwise (the release script checks it).
- Optional lines right below "## Unreleased":
    Security: yes                            a security fix, shown prominently
    Manual: <English text> | <Italian text>  the update needs manual steps (no one-click update)
- A Manual release turns one-click updates off for it AND for every later version,
  until the owner is past it. Its text must give everyone, copies made with the
  Deploy button included, a complete way to get the code: point to "Update by hand"
  in the README. At most 4000 characters per language.
-->

## Unreleased

### English

### Italiano

## 1.0.1 - 2026-12-24

### English

- An assistant that reads your rules no longer shows "Needs a step" because of its long chats: when a chat comes back to your memory after a pause, it is not counted as a new one that skipped the rules. The count of each assistant's chats starts again with this update.

### Italiano

- Un assistente che legge le tue regole non risulta più "Da sistemare" per colpa delle chat lunghe: quando una chat torna alla memoria dopo una pausa, non conta come una nuova che non ha letto le regole. Con questo aggiornamento il conteggio delle chat di ogni assistente riparte da capo.

## 1.0.0 - 2026-12-24

### English

- The web interface has a new look: larger, quieter text, bigger buttons, one main thing to do on each page, and drawings where they help you find your way. Light and dark.
- Connections is now called Assistants. Addresses and saved links stay the same.
- Each assistant has its own page: what it may do, which notes it sees, how its last chats went and its latest changes. If some of its chats start without your rules, the page tells you what to do.
- Settings is rewritten in plain words and starts with what needs you, such as an access to GitHub that is about to end. Technical details are folded at the end.
- Today starts with the proposals waiting for you, then your projects, then the notes to tidy up when you have time.
- A change is shown as before and after, side by side, in Proposals, in Activity and in a note's history.
- Connect an assistant lists Claude, ChatGPT, Gemini, GitHub Copilot and the other apps, each with the places where you use it.
- Updating to 1.0.0 needs nothing from you: your notes, your assistants and your settings stay as they are.

### Italiano

- L'interfaccia web ha un aspetto nuovo: testi più grandi e più calmi, pulsanti più grandi, una sola cosa principale da fare in ogni pagina e disegni dove aiutano a orientarsi. Chiara e scura.
- Connessioni ora si chiama Assistenti. Indirizzi e link salvati restano gli stessi.
- Ogni assistente ha la sua pagina: cosa può fare, quali note vede, come sono andate le ultime chat e le sue ultime modifiche. Se alcune chat partono senza le tue regole, la pagina ti dice cosa fare.
- Le Impostazioni sono riscritte in parole semplici e iniziano da ciò che richiede te, come un accesso a GitHub che sta per scadere. I dettagli tecnici sono chiusi in fondo.
- Oggi inizia dalle proposte che aspettano una risposta, poi i progetti, poi le note da sistemare quando hai tempo.
- Una modifica si vede come prima e dopo, fianco a fianco, nelle Proposte, nell'Attività e nella cronologia di una nota.
- Collega un assistente elenca Claude, ChatGPT, Gemini, GitHub Copilot e le altre app, ognuna con i posti in cui la usi.
- Per passare alla 1.0.0 non devi fare nulla: note, assistenti e impostazioni restano come sono.

## 0.11.0 - 2026-12-23

### English

- Text you type in a note while it is being saved is no longer lost, and a save never puts an older text back over a newer one.
- If your sign-in ends while you write, the text of the note or of the rule is there again after you sign in.
- If an assistant changes a note while you write in it, your text stays: you are told, and saving again puts it in place of the new version, which stays in the history.
- A proposal changes exactly the line its card shows, in the section where the rule really goes, and the card says how many nested lines a removal takes away.
- Undoing a change, approving a proposal and moving a note are saved whole or not at all, so a failure halfway no longer leaves a note in two places or a rule twice.
- Ticking a step no longer closes a rule you are writing, several quick ticks are all saved, also in a note that has just changed, and a tick that can't be saved goes back.
- Opening another rule or the editor asks first when a rule isn't saved.
- Rules, status and next steps are read correctly in all nine languages, also with Windows line endings, code blocks, or accented or underlined headings.
- Ticking a step inside another step changes only that step.
- Search finds a note you have just saved, reads long sections to the end and works better in Japanese and Korean.
- The check for sensitive data catches more passwords, card numbers and IBANs, and no longer refuses the name of a password manager.
- Imported memories are all kept: very short, very long and very numerous entries are no longer dropped without a word.
- When Cloudflare or GitHub doesn't answer, you and your assistants are told in plain words, and a working memory is never sent back to the setup.
- You can rename your GitHub account, the memory's repository or its branch: the server keeps up by itself.
- You stay signed in while you use the web interface: the 30 days start over each day you open it.
- Pages refresh by themselves after a change and when you come back to the window, and an error no longer stays until you reload.
- When a page, a search or a language fails to load, you see a message instead of an empty screen.
- Activity no longer lists a change twice, keeps the older ones open while new ones arrive, and offers Undo only where it can be done.
- Editing a note with Windows line endings changes only the lines you touch.
- Links between notes work from a note's own folder, also with spaces in names, and can lead to a heading.
- Dialogs no longer close or lose a message by mistake, and screen readers announce their titles.
- Enter no longer sends or saves while you are still composing a word in Japanese, Chinese or Korean.
- Dates and months follow your own time zone, and German dates are written correctly.
- Archiving and restoring a project keeps its subfolder.
- Connected apps have the same badge as on the Connect page, and Connections counts all the other places you can connect.
- The first opening loads less: each page's code arrives when you open the page.
- npm run update finishes an update that failed the first time, and shows the steps to do by hand before installing.
- One-click updates can no longer jump over an older release that needs steps by hand.
- Claude Code plugin 1.0.1: it reminds you to save also after a refused memory write, and recognizes more ways of making a commit.

### Italiano

- Il testo che scrivi in una nota mentre si sta salvando non va più perso, e un salvataggio non rimette mai un testo vecchio sopra uno più nuovo.
- Se l'accesso scade mentre scrivi, dopo aver rifatto l'accesso ritrovi il testo della nota o della regola.
- Se un assistente cambia una nota mentre la scrivi, il tuo testo resta: vieni avvisato, e salvando di nuovo prende il posto della nuova versione, che resta nella cronologia.
- Una proposta cambia esattamente la riga mostrata nella sua scheda, nella sezione in cui la regola va davvero, e la scheda dice quante righe annidate toglie una rimozione.
- Annullare una modifica, approvare una proposta e spostare una nota si salvano per intero o per niente, quindi un errore a metà non lascia più una nota in due posti o una regola doppia.
- Spuntare un passo non chiude più la regola che stai scrivendo, più spunte rapide si salvano tutte, anche in una nota appena cambiata, e una spunta che non si può salvare torna indietro.
- Se una regola non è salvata, aprirne un'altra o aprire l'editor chiede prima conferma.
- Regole, stato e prossimi passi vengono letti correttamente in tutte le nove lingue, anche con i fine riga di Windows, i blocchi di codice o i titoli accentati o sottolineati.
- Spuntare un passo annidato cambia solo quel passo.
- La ricerca trova una nota appena salvata, legge le sezioni lunghe fino in fondo e funziona meglio in giapponese e coreano.
- Il controllo dei dati sensibili riconosce più password, numeri di carta e IBAN, e non rifiuta più il nome di un gestore di password.
- Le memorie importate si tengono tutte: le voci molto corte, molto lunghe o molto numerose non spariscono più in silenzio.
- Quando Cloudflare o GitHub non rispondono, tu e i tuoi assistenti lo leggete in parole semplici, e una memoria che funziona non torna mai alla configurazione.
- Puoi rinominare il tuo account GitHub, il repository della memoria o il suo ramo: il server si adegua da solo.
- Resti connesso finché usi l'interfaccia web: i 30 giorni ripartono ogni giorno che la apri.
- Le pagine si aggiornano da sole dopo una modifica e quando torni sulla finestra, e un errore non resta più lì finché non ricarichi.
- Se una pagina, una ricerca o una lingua non si carica, vedi un messaggio invece di una schermata vuota.
- Attività non elenca più due volte la stessa modifica, tiene aperte quelle più vecchie mentre ne arrivano di nuove e propone Annulla solo dove si può fare.
- Modificare una nota con i fine riga di Windows cambia solo le righe che tocchi.
- I link tra note funzionano partendo dalla cartella della nota, anche con spazi nei nomi, e possono puntare a un titolo.
- Le finestre di dialogo non si chiudono più per sbaglio e non nascondono i messaggi, e i lettori di schermo ne leggono il titolo.
- Invio non manda e non salva più mentre stai ancora componendo una parola in giapponese, cinese o coreano.
- Date e mesi seguono il tuo fuso orario, e le date in tedesco sono scritte correttamente.
- Archiviare e ripristinare un progetto mantiene la sua sottocartella.
- Le app collegate hanno lo stesso badge della pagina Collega, e Connessioni conta tutti gli altri posti che puoi collegare.
- La prima apertura carica meno: il codice di ogni pagina arriva quando la apri.
- npm run update porta a termine un aggiornamento fallito al primo tentativo e, prima di installare, mostra i passaggi da fare a mano.
- Gli aggiornamenti con un clic non possono più saltare una versione precedente che richiede passaggi manuali.
- Plugin per Claude Code 1.0.1: ricorda di salvare anche dopo una scrittura in memoria rifiutata e riconosce più modi di fare un commit.

## 0.10.1 - 2026-12-16

### English

- Your server starts as fast as before 0.10.0: the tools' formats are now prepared once for every language. In a memory written in one of the new languages, the rules of use also name a rule's scope with that language's word.

### Italiano

- Il tuo server si avvia di nuovo veloce come prima della 0.10.0: i formati degli strumenti si preparano una volta sola per tutte le lingue. In una memoria scritta in una delle nuove lingue, anche le regole d'uso chiamano l'ambito di una regola con la parola di quella lingua.

## 0.10.0 - 2026-12-16

### English

- A rule longer than 600 characters, When and Why included, is no longer cut short when you approve it or change it: the app tells you how long it is, so you can shorten it or split it. Assistants learn the limit from the memory's rules, and a proposal that doesn't fit is refused while they can still split it.
- A new setting, the size per note (issue #17): past it, a note is listed under what needs care, as today at 16 KB, or you can have assistants' writes refused. A refused assistant is asked to split the note; it can still make an oversized note smaller, and your own saves are never limited.
- One AI Memory is also in Spanish, Brazilian Portuguese, French, German, Japanese, Korean and Simplified Chinese: the interface, and a new memory itself, with its folder and file names, starter notes and section headings in that language. Settings chooses the language from a list.

### Italiano

- Una regola più lunga di 600 caratteri, con Quando e Perché, non viene più tagliata quando la approvi o la cambi: l'app ti dice quanto è lunga, così puoi accorciarla o dividerla. Gli assistenti trovano il limite nelle regole della memoria, e una proposta che non ci sta viene rifiutata finché possono ancora dividerla.
- Una nuova impostazione, la dimensione per nota (issue #17): oltre quella, una nota finisce tra quello che va sistemato, come oggi a 16 KB, oppure puoi far rifiutare le scritture degli assistenti. All'assistente rifiutato viene chiesto di dividere la nota; può comunque rimpicciolire una nota troppo grande, e i tuoi salvataggi non hanno mai limiti.
- One AI Memory è anche in spagnolo, portoghese brasiliano, francese, tedesco, giapponese, coreano e cinese semplificato: l'interfaccia, e una memoria nuova, con nomi di cartelle e file, note iniziali e titoli delle sezioni in quella lingua. Nelle Impostazioni la lingua si sceglie da un elenco.

## 0.9.1 - 2026-12-09

### English

- Searching and loading the memory use less of Cloudflare's CPU, so fewer requests go past the free plan's 10 ms. Your server now remembers between requests what it worked out from your notes (their titles, summaries, sizes and searchable text) until a note changes, and makes snippets only for the results it shows.

### Italiano

- Cercare e caricare la memoria usa meno CPU di Cloudflare, quindi meno richieste superano i 10 ms del piano gratuito. Il tuo server ora ricorda tra una richiesta e l'altra quello che ricava dalle note (titoli, riassunti, dimensioni e testo da cercare) finché una nota non cambia, e prepara gli estratti solo per i risultati che mostra.

## 0.9.0 - 2026-12-09

### English

- Approving a proposal no longer garbles the line: a line the assistant copied with its "- " goes in as a plain list item, and "When: … Why: …" is added only to rules, not to other lists such as your active projects.
- Proposals can change, remove or add the rows of a table, such as your memory map, and the line in the section a proposal names comes before a similar one elsewhere.
- The preview of a proposal follows the section you pick: it adds or drops "When: … Why: …", and approving writes exactly the line it shows.
- Connect an assistant is simpler: pick your assistant (Claude, ChatGPT, Gemini, GitHub Copilot or another app), then where you use it. Each guide is a few numbered steps, with today's alternatives folded under "Prefer to do it by hand?", and it ends by telling you when the connection works.
- Each cloud agent has its own guide, in that app's own words: Codex cloud, Claude Code on the web, Antigravity's remote agents, Copilot's cloud agent and any other one. The token is created in the guide itself, and the block for AGENTS.md says to commit and push it, since a cloud agent reads the repository, not your computer.
- A message to paste into a new chat, at the top of the page and at the end of each guide, makes the assistant load your memory, add the line that keeps it on to its own instructions (or tell you where to paste it) and say what it knows about you, so you see it works.
- Copilot CLI has its own guide.

### Italiano

- Approvare una proposta non rovina più la riga: una riga che l'assistente ha copiato con il suo "- " entra come semplice voce di elenco, e "Quando: … Perché: …" si aggiunge solo alle regole, non ad altri elenchi come i tuoi progetti attivi.
- Le proposte possono cambiare, togliere o aggiungere le righe di una tabella, come la mappa della tua memoria, e la riga nella sezione che la proposta indica viene prima di una simile altrove.
- L'anteprima di una proposta segue la sezione che scegli: aggiunge o toglie "Quando: … Perché: …", e approvare scrive esattamente la riga che mostra.
- Collegare un assistente è più semplice: scegli il tuo assistente (Claude, ChatGPT, Gemini, GitHub Copilot o un'altra app), poi dove lo usi. Ogni guida è fatta di pochi passaggi numerati, con le alternative di oggi raccolte sotto "Preferisci farlo a mano?", e alla fine ti dice quando il collegamento funziona.
- Ogni agente nel cloud ha la sua guida, con le parole della sua app: Codex cloud, Claude Code sul web, gli agenti remoti di Antigravity, l'agente nel cloud di Copilot e qualsiasi altro. Il token si crea nella guida stessa, e il blocco per AGENTS.md dice di fare commit e push, perché un agente nel cloud legge il repository, non il tuo computer.
- Un messaggio da incollare in una nuova chat, in cima alla pagina e alla fine di ogni guida, fa caricare la memoria all'assistente, gli fa aggiungere alle sue istruzioni la riga che la tiene attiva (o dire dove incollarla) e dire cosa sa di te, così vedi che funziona.
- Copilot CLI ha la sua guida.

## 0.8.0 - 2026-12-08

### English

- A plugin for Claude Code: it reads your memory at the start of every session, keeps its rules when the conversation is compacted, and after a commit stops once to save what it learned. Connections → Connect an assistant → Claude Code gives the two commands to install it, and the message to paste into Claude Code now installs it too.
- Cloud agents can connect: agents that work without a browser, like Codex cloud and Antigravity's remote agents, connect with a token you create in Connections → Connect an assistant → Cloud agents. The guide gives the block to add to the project's AGENTS.md. Each token is a connection like the others, with its own name, access, history and Revoke button; if an agent loses its token, Regenerate gives the same connection a new one.
- Connections is tidier: each card shows Access, and Rename and Revoke are in a … menu beside it.
- Search by meaning now updates its index once your memory has been unchanged for two minutes, not after every save. Assistants save several notes seconds apart, so a busy day uses about 40% fewer Cloudflare KV writes, further from the free plan's 1,000 a day. A note you just saved is found by its words at once and by its meaning a couple of minutes later.
- Code blocks in your notes have a copy button in their top-right corner.

### Italiano

- Un plugin per Claude Code: legge la tua memoria all'inizio di ogni sessione, ne tiene le regole quando la conversazione viene compattata, e dopo un commit si ferma una volta per salvare quello che ha imparato. Connessioni → Collega un assistente → Claude Code dà i due comandi per installarlo, e il messaggio da incollare in Claude Code ora lo installa a sua volta.
- Anche gli agenti nel cloud si collegano: quelli che lavorano senza browser, come Codex cloud e gli agenti remoti di Antigravity, usano un token che crei in Connessioni → Collega un assistente → Agenti nel cloud. La guida dà il blocco da aggiungere ad AGENTS.md nel progetto. Ogni token è una connessione come le altre, con il suo nome, il suo accesso, la sua storia e il pulsante Revoca; se un agente perde il token, Rigenera dà un token nuovo alla stessa connessione.
- Connessioni è più ordinata: ogni scheda mostra Accesso, e Rinomina e Revoca sono in un menu … lì accanto.
- La ricerca per significato ora aggiorna il suo indice quando la memoria resta invariata per due minuti, non dopo ogni salvataggio. Gli assistenti salvano più note a pochi secondi l'una dall'altra, quindi una giornata intensa usa circa il 40% di scritture KV di Cloudflare in meno, più lontano dal limite di 1.000 al giorno del piano gratuito. Una nota appena salvata si trova subito per parole e, un paio di minuti dopo, anche per significato.
- I blocchi di codice nelle note hanno un pulsante per copiarli, in alto a destra.

## 0.7.1 - 2026-12-08

### English

- The install guide, in the README and on the website, now explains the first GitHub connection: Cloudflare doesn't bring you back to its form afterwards, so press the Deploy button again and choose your account.

### Italiano

- La guida all'installazione, nel README e sul sito, ora spiega il primo collegamento a GitHub: dopo, Cloudflare non ti riporta al suo modulo, quindi premi di nuovo il pulsante Deploy e scegli il tuo account.

## 0.7.0 - 2026-12-08

### English

- Unsaved changes are no longer lost: leaving a note or a rule you are editing, by a link, Back, Cancel or closing the tab, asks first.
- The one-key shortcuts for a proposal (A to approve; D to discard in English, S in Italian) now work only inside the proposal you opened, so a key pressed elsewhere no longer changes your rules.
- On phones, Settings is a button next to the theme switch, with the new-version dot, instead of hiding past the edge of the menu; waiting proposals put their buttons under the text.
- Ticking a next step on Today or archiving a project offers Undo; error messages stay until you close them, and every window has a close button.
- Today shows Memory health first when something needs care, keeps each step to two lines, and describes the memory's size in plain words.
- Search shows snippets without Markdown, with the words you looked for in bold, and calls notes by the same names as the library.
- Better with screen readers and the keyboard: checkboxes are named, focus moves to each page's title, search announces its results, and the theme, language and filter choices work with the arrow keys.
- Easier to see and use: checkboxes and switches have clearer borders, library titles can take two lines, Revoke is red, the button that removes a protection is bigger, Access asks for at least one folder when you limit a connection to some, and when your server can't be reached the app says so in your language.
- The interface loads faster: the squirrel logos are much smaller images.
- Connections shows how each assistant's chats of the last two weeks went: how many read your rules and how many saved something. When too many skip your rules, a link opens that app's guide, with the line for its preferences that fixes it.

### Italiano

- Le modifiche non salvate non si perdono più: lasciare una nota o una regola che stai scrivendo, con un link, Indietro, Annulla o chiudendo la scheda, chiede prima.
- Le scorciatoie da un tasto per una proposta (A per approvare; D per scartare in inglese, S in italiano) ora funzionano solo dentro la proposta aperta, così un tasto premuto altrove non cambia più le tue regole.
- Su telefono le Impostazioni sono un pulsante accanto al tema, con il punto della nuova versione, invece di nascondersi oltre il bordo del menu; le proposte in attesa mettono i pulsanti sotto il testo.
- Segnare come fatto un passo in Oggi o archiviare un progetto offre Annulla; i messaggi di errore restano finché non li chiudi, e ogni finestra ha un pulsante per chiuderla.
- Oggi mostra prima la Salute della memoria quando c'è qualcosa da sistemare, tiene ogni passo in due righe e descrive il peso della memoria in parole semplici.
- La ricerca mostra gli estratti senza Markdown, con le parole cercate in evidenza, e chiama le note con gli stessi nomi della libreria.
- Meglio con i lettori di schermo e la tastiera: le caselle hanno un nome, il focus va al titolo di ogni pagina, la ricerca annuncia i risultati, e le scelte di tema, lingua e filtri funzionano con le frecce.
- Più facile da vedere e usare: caselle e interruttori hanno bordi più chiari, i titoli della libreria possono andare su due righe, Revoca è in rosso, il pulsante che toglie una protezione è più grande, Accesso chiede almeno una cartella quando limiti una connessione ad alcune, e quando il tuo server non risponde l'app lo dice nella tua lingua.
- L'interfaccia si carica più in fretta: i loghi dello scoiattolo sono immagini molto più leggere.
- Connessioni mostra com'è andata con le chat di ogni assistente nelle ultime due settimane: quante hanno letto le tue regole e quante hanno salvato qualcosa. Quando troppe saltano le regole, un link apre la guida di quell'app, con la riga per le sue preferenze che rimedia.

## 0.6.1 - 2026-12-07

### English

- Connecting Claude now tells you what to do when Claude opens without the form: your account can't add a custom connector, because the Free plan allows only one, and on Team and Enterprise plans an organization owner adds it.

### Italiano

- Il collegamento di Claude ora spiega cosa fare quando Claude si apre senza il modulo: il tuo account non può aggiungere un connettore personalizzato, perché il piano Free ne consente uno solo, e sui piani Team ed Enterprise lo aggiunge un proprietario dell'organizzazione.

## 0.6.0 - 2026-12-07

### English

- Assistants that can write now see what needs care in the memory when they load it: notes grown too large, broken links, untitled entries, and projects or plans whose status hasn't changed in 60 days. They don't tidy on their own: at the end of a task they offer to, and archive finished notes rather than delete them.
- Today also flags any note with a Status section that hasn't changed in 60 days, not only projects, and assistants now give plans a Status section, as they do projects.

### Italiano

- Gli assistenti che possono scrivere ora vedono cosa va sistemato nella memoria quando la caricano: note troppo lunghe, link rotti, voci senza titolo, e progetti o piani il cui stato non cambia da 60 giorni. Non riordinano da soli: alla fine di un lavoro si offrono di farlo, e archiviano le note concluse invece di eliminarle.
- Oggi segnala anche ogni nota con una sezione Stato ferma da 60 giorni, non solo i progetti, e ora gli assistenti danno una sezione Stato anche ai piani, come ai progetti.

## 0.5.3 - 2026-12-06

### English

- The listing in the official MCP Registry shows the current version. The app itself doesn't change.

### Italiano

- La scheda nel registro ufficiale MCP mostra la versione attuale. L'app in sé non cambia.

## 0.5.2 - 2026-12-06

### English

- The website's animations play in place: the page around them no longer moves up and down. The app itself doesn't change.

### Italiano

- Le animazioni del sito restano al loro posto: la pagina intorno non si sposta più su e giù. L'app in sé non cambia.

## 0.5.1 - 2026-12-06

### English

- The README's pictures show the new look. The app itself doesn't change.

### Italiano

- Le immagini del README mostrano il nuovo aspetto. L'app in sé non cambia.

## 0.5.0 - 2026-12-06

### English

- A new look for the whole interface, like a field notebook: notes on paper, thin lines instead of boxes, titles in a serif type and each assistant in its own ink colour. Everything works as before, on the computer and on the phone, in the light and the dark theme, guided setup and connection guides included.
- The website has the new look too, with two new sections: every change signed by the assistant that made it, and the rules that matter waiting for your OK.

### Italiano

- Un aspetto nuovo per tutta l'interfaccia, come un taccuino: le note su carta, linee sottili al posto dei riquadri, titoli con le grazie e ogni assistente con il suo colore d'inchiostro. Tutto funziona come prima, sul computer e sul telefono, con il tema chiaro e quello scuro, installazione guidata e guide per collegare gli assistenti comprese.
- Anche il sito ha il nuovo aspetto, con due sezioni nuove: ogni modifica firmata dall'assistente che l'ha fatta, e le regole che contano che aspettano il tuo OK.

## 0.4.4 - 2026-12-04

### English

- One AI Memory is listed in the official MCP Registry, where apps and directories look for servers to connect. Each listing points to the install page: everyone still runs their own server. The app itself doesn't change.

### Italiano

- One AI Memory è nel registro ufficiale MCP, dove app e cataloghi cercano i server da collegare. La scheda rimanda alla pagina di installazione: ognuno continua ad avere il proprio server. L'app in sé non cambia.

## 0.4.3 - 2026-12-04

### English

- Links to the website now show a picture when shared in chats and on social networks, with the new tagline. The app itself doesn't change.

### Italiano

- I link al sito ora mostrano un'immagine quando li condividi in chat e sui social, con il nuovo slogan. L'app in sé non cambia.

## 0.4.2 - 2026-12-04

### English

- The website and the README open with what One AI Memory changes for you: the same request in a new chat, without and with it, and who it's for, with examples. The app itself doesn't change.

### Italiano

- Il sito e il README si aprono con quello che One AI Memory cambia per te: la stessa richiesta in una nuova chat, senza e con, e per chi è, con degli esempi. L'app in sé non cambia.

## 0.4.1 - 2026-12-04

### English

- The README and the website explain in plain words what One AI Memory is for, why it helps and who it's for; the technical details moved to TECHNICAL.md. The app itself doesn't change.

### Italiano

- Il README e il sito spiegano con parole semplici a cosa serve One AI Memory, perché è utile e per chi è; i dettagli tecnici sono passati in TECHNICAL.md. L'app in sé non cambia.

## 0.4.0 - 2026-12-04

### English

- Search by meaning: assistants (memory_search) and Ctrl K also find notes written with other words or in another language. It runs on Workers AI in your own Cloudflare account, within its daily free allowance, and is on by default; turn it off in Settings, which then deletes its index.
- Settings shows how far search by meaning has got: the first time, it prepares the index while the page is open, and afterwards it follows every change by itself.
- Search by keyword ignores words that say nothing, like "the", "of", "che" or "di", so they no longer decide the results.

### Italiano

- Ricerca per significato: gli assistenti (memory_search) e Ctrl K trovano anche le note scritte con altre parole o in un'altra lingua. Funziona con Workers AI nel tuo account Cloudflare, dentro la sua quota gratuita giornaliera, ed è attiva fin da subito; puoi spegnerla nelle Impostazioni, che allora ne eliminano l'indice.
- Le Impostazioni mostrano a che punto è la ricerca per significato: la prima volta prepara l'indice mentre la pagina è aperta, poi segue da sola ogni modifica.
- La ricerca per parole ignora le parole che non dicono nulla, come "il", "di", "che" o "the", così non decidono più i risultati.

## 0.3.2 - 2026-12-04

### English

- The search in the top bar no longer breaks onto two lines in windows narrower than about 1360 pixels: there it shows only its icon and Ctrl K.
- Right after an update, Settings no longer shows a "Latest version" older than the one installed: the server reads the version list again as soon as it runs a new version.

### Italiano

- La ricerca nella barra in alto non va più a capo nelle finestre più strette di circa 1360 pixel: lì mostra solo l'icona e Ctrl K.
- Subito dopo un aggiornamento, le Impostazioni non mostrano più un'"Ultima versione" più vecchia di quella installata: il server rilegge l'elenco delle versioni appena esegue una versione nuova.

## 0.3.1 - 2026-12-04

### English

- Note summaries, project statuses, next steps and titles keep the underscores inside words: memory_append no longer shows as memoryappend.

### Italiano

- Riassunti delle note, stato dei progetti, prossimi passi e titoli mantengono i trattini bassi dentro le parole: memory_append non diventa più memoryappend.

## 0.3.0 - 2026-12-04

### English

- Proposals can now change or remove a rule, not only add one, in context.md or a project note: the card shows the line struck through and its replacement, and you choose the group a new rule goes in.
- When a new rule looks like an existing one, the proposal says so and offers to change that one instead.
- Discarding a proposal asks why (optional): every assistant reads the reason at the start of a chat and stops proposing the same thing.
- Rules grouped under subheadings show as numbered cards again, and those subheadings appear in the outline.
- Edit, add or delete a rule right from its card, and tick next steps on the page, without opening the whole note.
- Rename a note or move it to another folder.
- A project whose status and next steps come after other sections opens with a summary of them, and the library shows each project's status under its name.
- Lessons and journals show as a list of entries, newest first, with a filter; assistants can give each entry a title.
- New project notes start with a one-line summary, then Status and Next steps; assistants see each note's summary in the memory's index.
- A new Activity page lists every change to the memory, by you and your assistants, day by day: filter by who made it, open one to see what it changed line by line, and undo it.
- A note's history shows what each change did, and can restore the note as it was after any of them.
- Assistants can change one passage of a note without rewriting the whole file, so a long note no longer risks losing parts in a rewrite.
- Assistants can load a project together with the memory: its note and the lessons that mention it come in one step.
- Three ready-made commands in apps that support them (Claude among them): Wrap up the session, Start a project, Tidy the memory.
- Apps that support it can attach any note of the memory to a conversation.
- The rules every assistant receives now say how to write for the next reader: status first, each fact once, titles on lessons, short notes.
- Choose what each connection may do after connecting it: write, propose changes that wait for your approval, or only read. A connection approved as read-only stays so until you connect it again.
- Limit a connection to some folders: it sees and changes only those notes, plus context.md and the proposals.
- See exactly what a connection receives at the start of each chat, and how large it is, before you save its access.
- Memory opens on Today: what waits for you, each project's status and open next steps (tick them there), and the memory's health: how much of it every chat loads, and what to tidy.
- Archive a finished project: it moves to the archive folder, folds away at the bottom of the library and leaves the index assistants load, but stays searchable. Restore it in one click.
- Each note lists the notes that mention it, and the health check finds links that lead nowhere.
- Import the memories of another assistant, ChatGPT's for example: each line becomes a proposal for context.md, leaving out what context.md already says and what looks like sensitive data.

### Italiano

- Le proposte ora possono cambiare o togliere una regola, non solo aggiungerla, in context.md o in una nota di progetto: la scheda mostra la riga barrata e quella nuova, e scegli tu il gruppo in cui va una regola nuova.
- Quando una regola nuova somiglia a una che c'è già, la proposta lo dice e offre di cambiare quella.
- Quando scarti una proposta puoi dire perché (facoltativo): ogni assistente legge il motivo all'inizio della chat e smette di riproporla.
- Le regole raggruppate sotto sottotitoli tornano a essere schede numerate, e i sottotitoli compaiono nell'indice della nota.
- Modifica, aggiungi o elimina una regola direttamente dalla sua scheda, e spunta i prossimi passi sulla pagina, senza aprire tutta la nota.
- Rinomina una nota o spostala in un'altra cartella.
- Un progetto con stato e prossimi passi dopo altre sezioni si apre con un riassunto, e la libreria mostra lo stato di ogni progetto sotto il nome.
- Lezioni e diari si leggono come un elenco di voci, dalla più recente, con un filtro; gli assistenti possono dare un titolo a ogni voce.
- Le nuove note di progetto iniziano con una riga di riassunto, poi Stato e Prossimi passi; gli assistenti vedono il riassunto di ogni nota nell'indice della memoria.
- La nuova pagina Attività elenca ogni modifica alla memoria, tua e degli assistenti, giorno per giorno: filtra per chi l'ha fatta, aprila per vedere cosa ha cambiato riga per riga, e annullala.
- La cronologia di una nota mostra cosa ha fatto ogni modifica, e può riportare la nota com'era dopo una qualsiasi di esse.
- Gli assistenti possono cambiare un solo passaggio di una nota senza riscriverla tutta, così una nota lunga non rischia più di perdere pezzi.
- Gli assistenti possono caricare un progetto insieme alla memoria: la sua nota e le lezioni che lo citano arrivano in un solo passo.
- Tre comandi pronti nelle app che li supportano (tra cui Claude): Wrap up the session (chiude la sessione), Start a project (inizia un progetto), Tidy the memory (riordina la memoria).
- Nelle app che lo supportano puoi allegare qualsiasi nota della memoria a una conversazione.
- Le regole che ogni assistente riceve ora dicono come scrivere per chi legge dopo: prima lo stato, ogni fatto una volta, titoli sulle lezioni, note brevi.
- Scegli cosa può fare ogni connessione dopo averla collegata: scrivere, proporre modifiche che aspettano la tua approvazione, o solo leggere. Una connessione approvata in sola lettura resta così finché non la colleghi di nuovo.
- Limita una connessione ad alcune cartelle: vede e cambia solo quelle note, più context.md e le proposte.
- Guarda esattamente cosa riceve una connessione all'inizio di ogni chat, e quanto pesa, prima di salvarne l'accesso.
- Memoria si apre su Oggi: cosa ti aspetta, lo stato e i prossimi passi aperti di ogni progetto (li spunti lì), e la salute della memoria: quanto ne carica ogni chat e cosa riordinare.
- Archivia un progetto finito: va nella cartella dell'archivio, si ripiega in fondo alla libreria ed esce dall'indice che caricano gli assistenti, ma resta cercabile. Lo riprendi con un clic.
- Ogni nota elenca le note che la citano, e il controllo della salute trova i link che non portano da nessuna parte.
- Importa le memorie di un altro assistente, per esempio quelle di ChatGPT: ogni riga diventa una proposta per context.md, lasciando fuori quello che context.md dice già e quello che sembra un dato sensibile.

## 0.2.1 - 2026-12-03

### English

- Connections: rename a connection with Rename. The new name shows right away and goes into its next changes; changes already saved keep the old name.
- Install: the Install button now opens a short guide to Cloudflare's form first, and Continue opens the form in a new tab.

### Italiano

- Connessioni: rinomina una connessione con Rinomina. Il nuovo nome compare subito e finisce nelle sue prossime modifiche; quelle già salvate mantengono il vecchio nome.
- Installazione: il pulsante Installa ora apre prima una breve guida al modulo di Cloudflare, e Continua apre il modulo in una nuova scheda.

## 0.2.0 - 2026-12-03

### English

- Settings has a Version card: the version you run, what's new in each newer one, and an Update button.
- A dot on Settings means a new version is out; a security fix also shows a notice on the other pages.
- One-click updates: Update in Settings puts the new version into your copy of the project on GitHub, and Cloudflare publishes it in a few minutes. Your memory, connections and settings stay as they are.
- To turn one-click updates on, add your copy of the project to the GitHub App once: Settings → Version shows how.
- Installed from a terminal? After this update, new versions install with npm run update in the project folder.
- The interface's pages have new addresses (/proposals, /connections, /settings, /memory/…): update your bookmarks.
- In the AI apps the server is called "memory" in commands and configurations, and "One AI Memory" in ChatGPT, so it doesn't clash with ChatGPT's own Memory.

### Italiano

- Nelle Impostazioni c'è la scheda Versione: la versione in uso, le novità di ogni versione più recente e il pulsante Aggiorna.
- Un punto sulle Impostazioni segnala una nuova versione; una correzione di sicurezza compare anche in un avviso nelle altre pagine.
- Aggiornamento con un clic: Aggiorna nelle Impostazioni mette la nuova versione nella tua copia del progetto su GitHub, e Cloudflare la pubblica in pochi minuti. Memoria, connessioni e impostazioni restano come sono.
- Per attivare gli aggiornamenti con un clic, aggiungi una volta la tua copia del progetto all'app GitHub: Impostazioni → Versione spiega come.
- Hai installato dal terminale? Dopo questo aggiornamento le nuove versioni si installano con npm run update nella cartella del progetto.
- Le pagine dell'interfaccia hanno nuovi indirizzi (/proposals, /connections, /settings, /memory/…): aggiorna i segnalibri.
- Nelle app AI il server si chiama "memory" nei comandi e nelle configurazioni, e "One AI Memory" in ChatGPT, così non si confonde con la Memoria di ChatGPT.

## 0.1.0 - 2026-12-03

### English

- First version: one shared memory for your AI assistants, a remote MCP server on your Cloudflare account that keeps Markdown notes in your private GitHub repository.
- Guided setup from the browser with a private GitHub App, and a web interface to read, edit and govern the memory, in English and Italian.

### Italiano

- Prima versione: una memoria condivisa per i tuoi assistenti di IA, un server MCP remoto sul tuo account Cloudflare che tiene le note in Markdown nel tuo repository GitHub privato.
- Installazione guidata dal browser con una GitHub App privata, e un'interfaccia web per leggere, modificare e governare la memoria, in inglese e in italiano.
