<p align="center">
  <a href="design/icons/"><img src="design/icons/linux/hicolor/scalable/apps/one-ai-memory.svg" width="168" alt="One AI Memory: an engraved squirrel on periwinkle"></a>
</p>

# One AI Memory

Una sola memoria per tutti i tuoi assistenti AI: più account Claude, ChatGPT, Codex, Claude Code, Cursor, VS Code, Gemini e Antigravity.

È un server MCP remoto su **Cloudflare Workers**, con un'**interfaccia web** per leggere la memoria e governarla dal browser, in italiano o in inglese. La memoria è una cartella di file **Markdown in un repository GitHub privato**: la puoi leggere, modificare a mano e aprire in Obsidian. Ogni modifica fatta da un'AI diventa un commit che dice quale connessione l'ha fatta e con quale app (per esempio "via: Claude lavoro · Claude").

```
claude.ai (account 1) ─┐
claude.ai (account 2) ─┤                                  ┌─ app GitHub privata (solo il tuo account)
ChatGPT ───────────────┼── OAuth ──▶ Worker /mcp ─────────┤
Codex, Cursor, … ──────┤                ▲                 └─ repo privato della memoria (Markdown)
Claude Code ───────────┘                │
tu, dal browser ───────── sessione ──▶ Worker /  (interfaccia web e /api)
```

## Installazione

Ti servono un account GitHub e un account Cloudflare (il piano gratuito basta). Non devi installare niente sul computer, né copiare token o chiavi.

1. **Premi il pulsante.**

   [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/AndrianLeah/one-ai-memory)

   Cloudflare copia il progetto nel tuo GitHub, crea il Worker e il suo archivio e lo pubblica. Ti chiede una cosa sola: **il tuo nome utente GitHub** (`OWNER_GITHUB_LOGIN`). Solo quell'account potrà installare e aprire la memoria.

2. **Apri l'indirizzo del Worker** (lo trovi alla fine del deploy, finisce con `.workers.dev`) e segui l'installazione guidata, in quattro passi:
   1. **Collega GitHub.** Un clic crea su GitHub un'app privata, solo tua: One AI Memory la usa per leggere e scrivere la memoria e per riconoscerti quando entri. Su GitHub premi «Create GitHub App», poi «Authorize». Il nome proposto è `one-ai-memory-<tuo-utente>`. I nomi delle app sono unici su tutto GitHub: se quello è già preso, cambialo nella pagina di GitHub. Va bene qualsiasi nome.
   2. **Crea la memoria.** Si apre GitHub con un repository **privato** già compilato: crealo. Poi installa l'app: scegli «Only select repositories» e spunta solo il repository della memoria. Un'installazione su «All repositories» viene rifiutata, e l'installazione guidata ti spiega come cambiarla. Dentro il repository metto quattro file di partenza. Un repository pubblico viene rifiutato: la memoria deve restare privata.
   3. **Presentati.** Nome, lingua delle risposte, di cosa ti occupi e le regole che valgono per tutti gli assistenti: le scrivo io in `context.md`.
   4. **Collega gli assistenti.** Scegli le app che usi: per ognuna c'è il modo più rapido (vedi sotto).

**Dal computer, in alternativa al pulsante:** clona il repository e, con Node 22.18 o più recente,

```powershell
npm install
```

```powershell
npm run setup
```

Lo script ti chiede il nome utente GitHub, ti fa accedere a Cloudflare nel browser, pubblica e apre l'installazione guidata.

<details>
<summary>Installazione manuale (avanzata), senza installazione guidata</summary>

Se preferisci un'app OAuth e un token *fine-grained* tuoi, salvali come segreti del Worker. Quando `GITHUB_TOKEN`, `MEMORY_REPO` e `ALLOWED_GITHUB_USER_ID` ci sono tutti e tre, l'installazione guidata non compare.

- Una OAuth App su GitHub (Settings → Developer settings → OAuth Apps) con *Authorization callback URL* `https://<il-tuo-worker>/callback`.
- Un token *fine-grained* con accesso al solo repository della memoria e *Contents* in lettura e scrittura.
- Nel repository serve almeno un commit, per esempio `context.md`: i file di partenza sono in [`src/templates.ts`](src/templates.ts).

Salva **tutti** i valori come segreti, anche quelli che segreti non sono, come `MEMORY_REPO`. Dalla cartella del progetto, uno per volta: il comando ti chiede il valore e lo salva nel Worker.

```powershell
npx wrangler secret put GITHUB_TOKEN
```

| Segreto | Cosa contiene |
|---|---|
| `GITHUB_TOKEN` | Il token *fine-grained* |
| `MEMORY_REPO` | Il repository della memoria, per esempio `tuo-utente/memoria-ai` |
| `ALLOWED_GITHUB_USER_ID` | Il tuo ID numerico: il campo `id` di `https://api.github.com/users/<tuo-utente>` |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Il *Client ID* e un *Client secret* della OAuth App |
| `PUBLIC_URL` (facoltativo) | L'indirizzo pubblico del server, se vuoi fissarlo. Senza, vale l'indirizzo da cui lo apri |
| `MEMORY_BRANCH` (facoltativo) | Il branch della memoria, se non è `main` |
| `PROTECTED_PATHS` (facoltativo) | I file e le cartelle protetti all'inizio, separati da virgole (per esempio `context.md, regole/`). Senza, è protetto solo `context.md`. Poi li cambi dalle Impostazioni |

Perché segreti e non variabili: ogni `wrangler deploy` sostituisce le variabili impostate nella dashboard di Cloudflare con quelle di `wrangler.jsonc`, dove c'è solo `OWNER_GITHUB_LOGIN`. Le variabili spariscono al deploy successivo e il Worker torna all'installazione guidata, senza avvisare. I segreti invece restano.

**Se li avevi impostati come variabili** (le istruzioni di prima dicevano così), spostali nei segreti prima del prossimo deploy: copia i valori, elimina le variabili dalla dashboard (Workers & Pages → il Worker → Settings → Variables and secrets) e salvali di nuovo con `npx wrangler secret put <NOME>`.

</details>

## Collegare gli assistenti

Nell'interfaccia, **Connessioni → Collega un assistente** prepara il collegamento per ogni app. L'indirizzo è sempre `https://<il-tuo-worker>/mcp`. La prima volta si apre la pagina di consenso: dai un nome riconoscibile (per esempio «Claude lavoro»), scegli se può anche scrivere e accedi con GitHub.

| App | Come |
|---|---|
| Claude (web, app desktop, telefono) | Un pulsante apre Claude con il connettore già compilato: premi «Aggiungi». Una volta per account; Claude Code con lo stesso account lo trova da solo |
| Cursor · Grok Build, VS Code (Copilot), LM Studio | Un pulsante di installazione diretta |
| Claude Code, Codex, Gemini CLI · Antigravity | Un comando da copiare, il blocco per il file di configurazione, oppure un messaggio da incollare all'assistente perché si configuri da solo |
| ChatGPT | I passi guidati: il collegamento completo c'è sui piani Business, Enterprise ed Edu |
| Altre app con MCP remoto e OAuth (Zed, Warp, Raycast, Devin…) | L'indirizzo e la configurazione JSON |

Le regole arrivano già dal server. L'unica cosa che il server non può garantire è che l'assistente chiami `memory_context` all'inizio: per renderlo più affidabile, la stessa pagina ti dà una riga da aggiungere alle preferenze di ogni account o app.

## L'interfaccia web

Apri l'indirizzo del Worker nel browser, anche dal telefono, e accedi con GitHub: entra solo il tuo account. C'è un tema chiaro e uno scuro, in italiano o in inglese.

- **Memoria**: la libreria delle note e la nota aperta, con il Markdown già formattato. Le regole compaiono come schede con «Quando» e «Perché», e accanto ci sono l'indice della nota e chi l'ha scritta, ricavato dalla cronologia git. Da qui modifichi, crei ed elimini le note; <kbd>Ctrl</kbd> <kbd>K</kbd> cerca in tutta la memoria.
- **Proposte**: le regole proposte dagli assistenti. Approvando, la regola entra nella sezione delle regole del suo file (in `context.md` sotto «Regole globali») e la proposta sparisce dal file delle proposte; puoi ritoccarne il testo prima. Ogni decisione presa da qui diventa un commit («Proposta approvata: …» o «Proposta scartata: …») e la ritrovi nelle schede Approvate e Scartate; quelle prese a mano fuori dall'interfaccia non compaiono.
- **Connessioni**: ogni assistente collegato, con il nome che gli hai dato, i permessi, l'ultimo uso e l'attività delle ultime due settimane. Da qui revochi una connessione o ne colleghi una nuova.
- **Impostazioni**: i file e le cartelle protetti e il controllo dei dati sensibili, che valgono subito anche per gli assistenti; il tema e la lingua dell'interfaccia, che valgono per quel browser; il repository della memoria e l'accesso a GitHub, da consultare (l'app si rinnova da sola).

Dall'interfaccia scrivi tu, con il tuo nome GitHub: puoi modificare anche i file protetti (la protezione vale per le AI) e ogni modifica diventa un commit "via: <tuo utente> · web".

## Uguale per ogni AI

La memoria non dipende da nessun client: Claude, ChatGPT, Gemini e Codex ricevono le stesse regole, nello stesso modo.

- **Le regole d'uso stanno nel risultato di `memory_context`**, il primo tool che ogni assistente chiama: dove stanno le regole globali e quelle di progetto, come salvare, cosa non toccare. Le istruzioni di sistema dei server MCP non tutti i client le passano al modello; il risultato di un tool sì.
- **Le descrizioni dei tool sono autosufficienti** e nominano i file protetti.
- **I vincoli li impone il server**, non la buona volontà del modello: file protetti, controllo di versione, segreti, percorsi. Un'AI che ignora le istruzioni riceve comunque un rifiuto.
- **Il contenuto è Markdown semplice**, con link standard e niente sintassi di un'app specifica.

## Regole globali e regole di progetto

- **Regole globali** in `context.md`: ogni assistente le riceve all'inizio, con `memory_context`.
- **Regole di progetto** nella sezione «Regole del progetto» di ogni file di progetto (`progetti/<nome>.md`, oppure `projects/<name>.md` in una memoria in inglese): le legge chi lavora a quel progetto.
- Ogni regola dice quando si applica e perché, così non finisce applicata dove non c'entra.
- **`context.md` lo modifichi solo tu.** Il server rifiuta le modifiche delle AI (anche varianti come `Context.md`). Le AI propongono le nuove regole nel file delle proposte (`proposte.md`, o `proposals.md` in inglese) e `memory_context` mostra quante aspettano la tua revisione. Le approvi o le scarti dalla pagina **Proposte**, oppure a mano da GitHub, da Obsidian o da un clone locale.
- **Quali file sono protetti lo decidi dalla pagina Impostazioni.** All'inizio è protetto solo `context.md`. Puoi proteggere altri file o cartelle (per esempio `regole/`) o togliere una protezione, anche quella di `context.md`: in quel caso le connessioni con permesso di modifica possono cambiarlo, e l'interfaccia chiede conferma prima.

## Cosa possono fare gli assistenti

| Tool | Cosa fa |
|---|---|
| `memory_context` | Carica le regole d'uso della memoria, `context.md` (chi sei, regole globali, mappa) e l'indice di tutti i file |
| `memory_search` | Ricerca per parole, ignorando maiuscole e accenti |
| `memory_read` | Legge un file e la sua *version* |
| `memory_history` | Ultime modifiche: quando, perché, da quale connessione |
| `memory_write` | Crea o sostituisce un file. Per sostituirlo serve la *version* letta prima, così un'AI non cancella il lavoro di un'altra |
| `memory_append` | Aggiunge in fondo a un file con data e nome della connessione (registri, diario) |
| `memory_delete` | Elimina un file (resta recuperabile dalla cronologia git) |

I tool di scrittura compaiono solo nelle connessioni a cui hai dato il permesso di modifica, e non possono toccare i file protetti.

## Sicurezza

- **Un solo utente.** Può installare la memoria solo l'account GitHub indicato durante il deploy, e l'app che l'installazione crea deve appartenere a lui. Da lì in poi viene accettato solo il suo ID numerico, che non cambia nemmeno se rinomini l'account. Ogni passo dell'installazione richiede il tuo accesso, oppure verifica con GitHub, firmando con la chiave dell'app, che l'installazione sia tua.
- **Un'app GitHub con il minimo indispensabile.** L'app creata dall'installazione è privata e va installata solo sul repository della memoria, con «Only select repositories»: un'installazione su «All repositories» viene rifiutata. Per lavorare il server chiede a GitHub token che durano un'ora, firmati con la chiave dell'app e limitati al repository della memoria: possono leggere e scrivere i file (*Contents*) e leggere i metadati, nient'altro. Non c'è nessun token personale da rinnovare. La chiave e il segreto dell'app restano nel KV di Cloudflare, cifrato a riposo da Cloudflare: chi avesse accesso al tuo account Cloudflare potrebbe leggerli, come qualsiasi segreto del Worker.
- **La memoria resta privata.** L'installazione rifiuta i repository pubblici.
- **Consenso per ogni app.** Ogni nuova connessione mostra una pagina di consenso con il nome dell'app, la destinazione dei token, il nome che dai alla connessione e i permessi (solo lettura, oppure lettura e scrittura). Pagina di consenso, cookie e `state` sono gestiti da [`@cloudflare/workers-oauth-provider`](https://github.com/cloudflare/workers-oauth-provider), la libreria ufficiale di Cloudflare, con le protezioni richieste dalle specifiche MCP: niente framing, form non falsificabile, `state` legato al browser, PKCE.
- **Il token del login non viene conservato.** Serve solo a leggere il tuo ID e viene revocato subito.
- **Token cifrati.** Nel KV di Cloudflare i token delle connessioni sono salvati solo come hash, e i dati che ogni token porta con sé sono cifrati. Restano in chiaro il tuo ID GitHub e ciò che serve alla pagina Connessioni: il nome della connessione e dell'app, i permessi, l'ultimo uso e l'attività giorno per giorno.
- **Regole globali protette.** Finché `context.md` resta tra i percorsi protetti (lo è all'inizio), nessuna connessione può modificarlo o cancellarlo, e lo stesso vale per gli altri percorsi protetti: un'AI non può cambiare le regole per tutte le altre.
- **Interfaccia web chiusa.** La sessione è un identificativo casuale in un cookie `HttpOnly`, `Secure` e `SameSite=Strict`; nel KV ne resta solo l'hash, e a ogni richiesta l'account viene ricontrollato. Le modifiche sono accettate solo se partono dall'app stessa. Le note scritte dalle AI non possono eseguire codice: l'HTML dentro il Markdown non viene mai interpretato, e una Content Security Policy severa blocca script e immagini esterne.
- **Niente dati sensibili in memoria**, così se il repository venisse violato non uscirebbe nulla di sensibile. Il contenuto esiste in chiaro in due posti, il repository GitHub e la cache nel KV di Cloudflare. Il server rifiuta le scritture che contengono password, chiavi API, token, chiavi private, numeri di carta, IBAN o codici fiscali. Carte, IBAN e codici fiscali sono verificati con il loro checksum, per evitare falsi allarmi. I dati sensibili in forma libera (salute, dettagli privati di altre persone) non si possono riconoscere in modo affidabile: li vieta la regola che ogni assistente riceve da `memory_context` e dalle descrizioni dei tool. Il filtro vale per le scritture future; quello che è già nella cronologia git ci resta.
- **L'ultima parola è tua.** Quando il filtro blocca una scrittura, l'AI deve dirti cosa ha trovato e perché è rischioso. Se insisti, può ripetere la scrittura con `allow_sensitive: true`. Il commit registra «Sensitive-data check overridden at the user's request» e il tipo di dato, così resta traccia di ogni eccezione. Lo stesso controllo vale quando scrivi tu dall'interfaccia, che ti avvisa e salva solo se confermi; il commit allora registra «Sensitive-data check overridden by the owner». Dalle Impostazioni puoi anche spegnerlo: le scritture che lo avrebbero fatto scattare restano segnate nel commit («Sensitive-data check disabled in settings»). Le eccezioni delle ultime 100 modifiche le vedi elencate nelle Impostazioni.
- **Percorsi controllati.** Sono ammessi solo file `.md`, senza `..`, senza cartelle nascoste e con un limite di 200 KB per file.
- **Poche dipendenze**, tutte con versione bloccata. Il server usa l'SDK MCP ufficiale, la libreria OAuth di Cloudflare, `zod` e `@cfworker/json-schema`. L'interfaccia usa React, `react-markdown` con `remark-gfm`, le icone `lucide-react` e i font Geist e Newsreader, inclusi nell'app invece che caricati da Google.

## Revocare l'accesso

- **Una connessione:** nella pagina **Connessioni** premi *Revoca*: l'assistente perde subito l'accesso. Puoi anche rimuovere il connettore dall'app. Senza uso, i token scadono dopo 90 giorni.
- **L'interfaccia web:** *Esci* dal menu del tuo account chiude la sessione su quel browser. Le sessioni durano 30 giorni.
- **Tutto e subito:** su GitHub, Settings → Applications → Installed GitHub Apps, sospendi o disinstalla l'app della memoria: nessuno potrà più leggerla o scriverla.
- **Ripartire da zero:** su GitHub elimina l'app (Settings → Developer settings → GitHub Apps → l'app → Advanced → Delete GitHub App), poi riapri l'indirizzo del Worker. Il server se ne accorge e l'installazione guidata riparte dal passo 1. Le note restano nel repository: al passo 2 puoi dare alla nuova app lo stesso repository, e quello che c'è non viene sovrascritto.

  In alternativa puoi azzerare l'installazione a mano, dalla cartella del progetto, e poi riaprire l'indirizzo:

  ```powershell
  npx wrangler kv key delete install:v1 --binding OAUTH_KV --remote
  ```

  Se la vecchia app esiste ancora, il suo nome è già preso: dai un altro nome alla nuova app, oppure elimina prima la vecchia.

## Lingue

L'interfaccia è in italiano e in inglese: la scegli all'installazione, nella pagina di accesso e nelle Impostazioni. Anche la memoria nasce nella lingua scelta all'installazione (`proposte.md` o `proposals.md`, `progetti/` o `projects/`), e i server capiscono entrambe. Aggiungere un'altra lingua è facile: i testi sono file nel progetto, e [CONTRIBUTING.md](CONTRIBUTING.md) spiega come.

## Sviluppo

```powershell
npm run check
```

Il comando esegue il type-check di server e interfaccia, tutti i test (unitari, end-to-end con un vero client MCP, sull'API dell'interfaccia e sull'installazione guidata, sempre contro un GitHub simulato che fa anche la parte dell'app GitHub), la build dell'interfaccia e quella del Worker in modalità *dry run*.

Per vedere l'interfaccia con note, proposte e connessioni di esempio, senza account né segreti:

```powershell
npm run demo
```

poi apri `http://localhost:8790/login`: la demo salta GitHub ed entra direttamente. Ogni passo dell'installazione guidata si vede su `http://localhost:8790/api/demo/setup/<passo>` (`github`, `signin`, `repo`, `public`, `choose`, `profile`, `connect`); `http://localhost:8790/api/demo/app` torna all'app. Tutto vive in memoria e si azzera a ogni riavvio.

Per provare il server MCP nel runtime vero di Cloudflare, sempre senza account, apri due terminali:

```powershell
npm run smoke:worker
```

```powershell
npm run smoke:client
```

Per provare l'installazione vera in locale, crea un file `.dev.vars` con `OWNER_GITHUB_LOGIN=<tuo-utente>` e avvia `npm run dev` (compila l'interfaccia e avvia il Worker su `http://localhost:8787`): l'installazione guidata crea un'app GitHub a parte, solo per l'indirizzo locale, con il nome `one-ai-memory-local-<tuo-utente>`. Mentre lavori sull'interfaccia, `npm run dev:web` in un secondo terminale la serve su `http://localhost:5173` con il ricaricamento automatico e passa il resto al Worker. Dopo l'accesso con GitHub ti ritrovi su `http://localhost:8787`: riapri `http://localhost:5173`, la sessione vale anche lì.

### Come funziona

- `src/index.ts`: configura OAuth e smista le richieste. `/mcp` è protetto da OAuth; `/oauth/` e `/.well-known/` li gestisce la libreria OAuth; `/api/setup` e `/setup/` vanno a `setup.ts`; `/authorize` va ad `auth.ts`; `/callback` ad `auth.ts` o a `web.ts`, secondo il cookie del login web; `/login` e `/api/` a `web.ts`; tutto il resto sono i file dell'interfaccia.
- `src/config.ts`: da dove arriva la configurazione, l'installazione guidata (salvata nel KV) o i segreti dell'installazione manuale, e i token dell'app GitHub, riusati finché valgono.
- `src/githubapp.ts`: l'app GitHub creata con un clic dal *manifest*, la firma RS256 dei JWT dell'app e i token di installazione.
- `src/setup.ts`, `src/templates.ts`: i passi dell'installazione guidata e i file di partenza della memoria, in italiano e in inglese.
- `src/auth.ts`, `src/html.ts`: pagina di consenso per collegare un assistente e controllo dell'account.
- `src/signin.ts`: il login con GitHub, condiviso tra assistenti e interfaccia web.
- `src/mcp.ts`: endpoint MCP *stateless* (un server nuovo per ogni richiesta, risposte JSON, nessun Durable Object).
- `src/tools.ts`: i 7 tool, le regole d'uso consegnate da `memory_context` e la protezione dei file.
- `src/web.ts`: sessione dell'interfaccia web e l'API che usa (note, ricerca, cronologia, proposte, connessioni, impostazioni).
- `src/proposals.ts`: legge le proposte e inserisce le regole approvate nella sezione giusta, in entrambe le lingue.
- `src/settings.ts`, `src/usage.ts`: impostazioni salvate nel KV e ultimo uso di ogni connessione.
- `src/i18n.ts`: i testi del server (pagina di consenso, errori, commit) in italiano e in inglese.
- `src/store.ts`: legge tutta la memoria al commit più recente con un solo download (tarball), la mette in cache nel KV per commit, e scrive tramite la Contents API di GitHub con controllo di versione. La data e l'autore dell'ultima modifica di ogni file arrivano da GraphQL (una richiesta ogni 200 file), anch'essi in cache per commit.
- `src/guard.ts`: controllo di percorsi, dimensioni e segreti.
- `web/`: l'interfaccia (React e Vite), con le traduzioni in `web/src/i18n/` e le istruzioni per ogni app in `web/src/clients.ts`. I colori di `web/src/styles/tokens.css` vengono dalle variabili del mockup in `design/one-ai-memory-ui.figcraft`.

Limiti: la memoria è pensata per qualche migliaio di file Markdown. Con il piano gratuito di Workers il limite pratico è il KV (1.000 scritture al giorno), molto sopra l'uso personale. Nel KV si scrive per:

- la copia della memoria in cache, una per ogni nuovo commit (anche fatto direttamente su GitHub), più una per le date dei file quando apri la libreria;
- il token dell'app GitHub, al massimo circa una volta all'ora;
- l'ultimo uso, al massimo una volta ogni 10 minuti per ogni connessione attiva;
- la libreria OAuth, quando colleghi un assistente e quando ne rinnova il token (circa una volta all'ora mentre lo usi);
- l'interfaccia web, due per ogni login e una per ogni salvataggio delle impostazioni, più qualcuna durante l'installazione.

## Licenza

MIT: puoi usarlo, modificarlo e ridistribuirlo liberamente, anche per lavoro, mantenendo l'avviso di copyright. Il testo completo è in [LICENSE](LICENSE).
