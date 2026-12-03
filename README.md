<p align="center">
  <a href="design/icons/"><img src="design/icons/linux/hicolor/scalable/apps/one-ai-memory.svg" width="168" alt="One AI Memory: an engraved squirrel on periwinkle"></a>
</p>

# One AI Memory

Una sola memoria per tutti i tuoi assistenti AI: più account Claude, ChatGPT, Gemini CLI, Codex, Claude Code.

È un server MCP remoto su **Cloudflare Workers**, con un'**interfaccia web** per leggere la memoria e governarla dal browser. La memoria è una cartella di file **Markdown in un repository GitHub privato**: la puoi leggere, modificare a mano e aprire in Obsidian. Ogni modifica fatta da un'AI diventa un commit che dice quale connessione l'ha fatta e con quale app (per esempio "via: Claude lavoro · Claude").

```
claude.ai (account 1) ─┐
claude.ai (account 2) ─┤                                  ┌─ GitHub OAuth (solo il tuo account)
ChatGPT ───────────────┼── OAuth ──▶ Worker /mcp ─────────┤
Gemini CLI / Codex ────┤                ▲                 └─ repo privato "memoria" (Markdown)
Claude Code ───────────┘                │
tu, dal browser ───────── sessione ──▶ Worker /  (interfaccia web e /api)
```

## Uguale per ogni AI

La memoria non dipende da nessun client: Claude, ChatGPT, Gemini e Codex ricevono le stesse regole, nello stesso modo.

- **Le regole d'uso stanno nel risultato di `memory_context`**, il primo tool che ogni assistente chiama: dove stanno le regole globali e quelle di progetto, come salvare, cosa non toccare. Le istruzioni di sistema dei server MCP non tutti i client le passano al modello; il risultato di un tool sì.
- **Le descrizioni dei tool sono autosufficienti** e nominano i file protetti.
- **I vincoli li impone il server**, non la buona volontà del modello: file protetti, controllo di versione, segreti, percorsi. Un'AI che ignora le istruzioni riceve comunque un rifiuto.
- **Il contenuto è Markdown semplice**, con link standard e niente sintassi di un'app specifica.

## Regole globali e regole di progetto

- **Regole globali** in `context.md`: ogni assistente le riceve all'inizio, con `memory_context`.
- **Regole di progetto** nella sezione «Regole del progetto» di `progetti/<nome>.md`: le legge chi lavora a quel progetto.
- Ogni regola dice quando si applica e perché, così non finisce applicata dove non c'entra.
- **`context.md` lo modifichi solo tu.** Il server rifiuta le modifiche delle AI (anche varianti come `Context.md`). Le AI propongono le nuove regole in `proposte.md` e `memory_context` mostra quante proposte aspettano la tua revisione. Le approvi o le scarti dalla pagina **Proposte** dell'interfaccia web, oppure a mano da GitHub, da Obsidian o da un clone locale.
- **Quali file sono protetti lo decidi dalla pagina Impostazioni.** Puoi proteggere altri file o cartelle (per esempio `regole/`) o togliere una protezione, anche quella di `context.md`: in quel caso le connessioni con permesso di modifica possono cambiarlo. All'inizio vale `PROTECTED_PATHS` in `wrangler.jsonc`; dal primo salvataggio delle Impostazioni (anche solo del controllo dei dati sensibili) conta l'elenco salvato lì, e `PROTECTED_PATHS` non viene più letto.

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

## L'interfaccia web

Apri l'indirizzo del Worker nel browser, anche dal telefono, e accedi con GitHub: entra solo l'account autorizzato. C'è un tema chiaro e uno scuro.

- **Memoria**: la libreria delle note e la nota aperta, con il Markdown già formattato. Le regole compaiono come schede con «Quando» e «Perché», e accanto ci sono l'indice della nota e chi l'ha scritta, ricavato dalla cronologia git. Da qui modifichi, crei ed elimini le note; <kbd>Ctrl</kbd> <kbd>K</kbd> cerca in tutta la memoria.
- **Proposte**: le regole proposte dagli assistenti. Approvando, la regola entra nella sezione delle regole del suo file (in `context.md` sotto «Regole globali») e la proposta sparisce da `proposte.md`; puoi ritoccarne il testo prima. Ogni decisione presa da qui diventa un commit («Proposta approvata: …» o «Proposta scartata: …») e la ritrovi nelle schede Approvate e Scartate; quelle prese a mano fuori dall'interfaccia non compaiono.
- **Connessioni**: ogni assistente collegato, con il nome che gli hai dato, i permessi, l'ultimo uso e l'attività delle ultime due settimane. Da qui revochi una connessione o copi l'indirizzo per collegarne una nuova.
- **Impostazioni**: i file e le cartelle protetti e il controllo dei dati sensibili, che valgono subito anche per gli assistenti, senza rifare il deploy; il tema, che vale solo per quel browser; il repository e la scadenza del token GitHub, che qui si possono solo consultare: il repository si cambia con `MEMORY_REPO` in `wrangler.jsonc` e un nuovo deploy, il token si rinnova con `npx wrangler secret put GITHUB_TOKEN` (la pagina spiega come).

Dall'interfaccia scrivi tu, con il tuo nome GitHub: puoi modificare anche i file protetti (la protezione vale per le AI) e ogni modifica diventa un commit "via: <tuo utente> · web".

## Sicurezza

- **Un solo utente.** Il login avviene con GitHub e viene accettato solo l'ID numerico in `ALLOWED_GITHUB_USER_ID`. L'ID è un numero fisso: non cambia nemmeno se rinomini il tuo account.
- **Consenso per ogni app.** Ogni nuova connessione mostra una pagina di consenso con il nome dell'app, la destinazione dei token, il nome che dai alla connessione e i permessi (solo lettura, oppure lettura e scrittura). Pagina di consenso, cookie e `state` sono gestiti da [`@cloudflare/workers-oauth-provider`](https://github.com/cloudflare/workers-oauth-provider), la libreria ufficiale di Cloudflare. Contiene le protezioni richieste dalle specifiche MCP: niente framing, form non falsificabile, `state` legato al browser, PKCE.
- **Nessun token GitHub personale conservato.** Il token del login serve solo a leggere il tuo ID e viene revocato subito. Il server accede alla memoria con un token *fine-grained* limitato al solo repository della memoria.
- **Token cifrati.** Nel KV di Cloudflare i token delle connessioni sono salvati solo come hash, e i dati che ogni token porta con sé sono cifrati. Restano in chiaro il tuo ID GitHub e ciò che serve alla pagina Connessioni: il nome della connessione e dell'app, i permessi, l'ultimo uso e l'attività giorno per giorno.
- **Regole globali protette.** Finché `context.md` resta tra i percorsi protetti (lo è all'inizio), nessuna connessione può modificarlo o cancellarlo, e lo stesso vale per gli altri percorsi protetti: un'AI non può cambiare le regole per tutte le altre. Per togliere la protezione l'interfaccia chiede conferma.
- **Interfaccia web chiusa.** La sessione è un identificativo casuale in un cookie `HttpOnly`, `Secure` e `SameSite=Strict`; nel KV ne resta solo l'hash, e a ogni richiesta l'account viene ricontrollato contro `ALLOWED_GITHUB_USER_ID`. Le modifiche sono accettate solo se partono dall'app stessa. Le note scritte dalle AI non possono eseguire codice: l'HTML dentro il Markdown non viene mai interpretato, e una Content Security Policy severa blocca script e immagini esterne.
- **Niente dati sensibili in memoria**, così se il repository venisse violato non uscirebbe nulla di sensibile. Il contenuto esiste in chiaro in due posti, il repository GitHub e la cache nel KV di Cloudflare. Il server rifiuta le scritture che contengono password, chiavi API, token, chiavi private, numeri di carta, IBAN o codici fiscali. Carte, IBAN e codici fiscali sono verificati con il loro checksum, per evitare falsi allarmi. I dati sensibili in forma libera (salute, dettagli privati di altre persone) non si possono riconoscere in modo affidabile: li vieta la regola che ogni assistente riceve da `memory_context` e dalle descrizioni dei tool. Il filtro vale per le scritture future; quello che è già nella cronologia git ci resta.
- **L'ultima parola è tua.** Quando il filtro blocca una scrittura, l'AI deve dirti cosa ha trovato e perché è rischioso. Se insisti, può ripetere la scrittura con `allow_sensitive: true`. Il commit registra «Sensitive-data check overridden at the user's request» e il tipo di dato, così resta traccia di ogni eccezione. Lo stesso controllo vale quando scrivi tu dall'interfaccia, che ti avvisa e salva solo se confermi; il commit allora registra «Sensitive-data check overridden by the owner». Dalle Impostazioni puoi anche spegnerlo: le scritture che lo avrebbero fatto scattare restano segnate nel commit («Sensitive-data check disabled in settings»). Le eccezioni delle ultime 100 modifiche le vedi elencate nelle Impostazioni.
- **Percorsi controllati.** Sono ammessi solo file `.md`, senza `..`, senza cartelle nascoste e con un limite di 200 KB per file.
- **Poche dipendenze**, tutte con versione bloccata. Il server usa l'SDK MCP ufficiale, la libreria OAuth di Cloudflare, `zod` e `@cfworker/json-schema`. L'interfaccia usa React, `react-markdown` con `remark-gfm`, le icone `lucide-react` e i font Geist e Newsreader, inclusi nell'app invece che caricati da Google.

## Installazione

Ti servono un account GitHub, un account Cloudflare (il piano gratuito basta) e Node 22.18 o superiore.

### 1. Il repository della memoria

1. Crea su GitHub un repository **privato**, per esempio `memoria-ai`.
2. Copia dentro il contenuto di [`memory-template/`](memory-template/) e personalizza `context.md` (chi sei e le tue regole globali). Serve almeno un commit.

### 2. Il token per leggere e scrivere la memoria

GitHub → Settings → Developer settings → **Fine-grained personal access tokens** → Generate new token:

- *Repository access*: **Only select repositories** → `memoria-ai`
- *Permissions → Repository → Contents*: **Read and write**
- *Expiration*: la più lunga che ti va bene. Segnati la data in cui rinnovarlo.

### 3. L'app OAuth per il login

GitHub → Settings → Developer settings → **OAuth Apps** → New OAuth App:

- *Homepage URL*: `https://one-ai-memory.<tuo-sottodominio>.workers.dev`
- *Authorization callback URL*: lo stesso indirizzo seguito da `/callback`

La stessa app serve per collegare gli assistenti e per entrare nell'interfaccia web: entrambi i login tornano su `/callback`, quindi basta questo indirizzo.

Il sottodominio `workers.dev` lo trovi nella dashboard di Cloudflare, alla voce Workers & Pages. Poi genera un *client secret*.

Il tuo ID numerico è il campo `"id"` di `https://api.github.com/users/<tuo-utente>`.

### 4. Configurazione e deploy

```powershell
npm install
npx wrangler login
npx wrangler kv namespace create OAUTH_KV
```

In [`wrangler.jsonc`](wrangler.jsonc) sostituisci i valori `REPLACE_WITH_…`: l'id del namespace KV appena creato, `PUBLIC_URL`, `MEMORY_REPO` (per esempio `tuo-utente/memoria-ai`) e `ALLOWED_GITHUB_USER_ID`. Poi:

```powershell
npx wrangler secret put GITHUB_CLIENT_ID
```

```powershell
npx wrangler secret put GITHUB_CLIENT_SECRET
```

```powershell
npx wrangler secret put GITHUB_TOKEN
```

```powershell
npm run deploy
```

Il comando compila l'interfaccia web (`vite build`, in `dist/web`) e pubblica il Worker insieme all'interfaccia: un solo progetto Cloudflare, un solo indirizzo.

**In alternativa**, con Cloudflare collegato a GitHub (Workers Builds): carica questo repository su GitHub, importalo dalla dashboard (Workers & Pages → Create → Import a repository) e ogni push su `main` farà il deploy da solo. Come comando di deploy imposta `npm run deploy`, così a ogni push viene compilata anche l'interfaccia. I tre segreti li imposti una volta sola, dalla dashboard o con `wrangler secret put`.

Aprendo `PUBLIC_URL` nel browser deve comparire la pagina di accesso dell'interfaccia web: entra con GitHub.

## Collegare gli assistenti

L'indirizzo è sempre `https://<il-tuo-worker>/mcp`: lo trovi, con queste stesse istruzioni, nella pagina **Connessioni** dell'interfaccia web. Alla prima connessione si apre la pagina di consenso: dai un nome riconoscibile (per esempio «Claude personale» o «Claude lavoro») e poi accedi con GitHub.

- **claude.ai e app Claude** (da fare su ogni account): Impostazioni → Connettori → *Aggiungi connettore personalizzato* → incolla l'indirizzo. Sugli account Team o Enterprise può servire che un amministratore abiliti i connettori personalizzati.
- **Claude Code**:
  ```powershell
  claude mcp add --transport http --scope user memoria https://<il-tuo-worker>/mcp
  ```
  poi `/mcp` dentro Claude Code per fare il login.
- **ChatGPT**: Impostazioni → App e connettori → impostazioni avanzate → attiva la *modalità sviluppatore*, poi crea un connettore con l'indirizzo e autenticazione OAuth. La disponibilità dipende dal piano.
- **Gemini CLI**: in `~/.gemini/settings.json`
  ```json
  { "mcpServers": { "memoria": { "httpUrl": "https://<il-tuo-worker>/mcp" } } }
  ```
  poi `/mcp auth memoria`.
- **Codex CLI**: `codex mcp add memoria --url https://<il-tuo-worker>/mcp` e poi `codex mcp login memoria` (controlla la sintassi con `codex mcp --help`).

L'app Gemini nel browser non supporta connettori MCP personalizzati.

### Una riga nelle preferenze di ogni account (facoltativa)

Le regole arrivano già dal server. L'unica cosa che il server non può garantire è che l'assistente chiami `memory_context` all'inizio. Per renderlo più affidabile, aggiungi questa riga alle preferenze personali di ogni account o app:

> All'inizio delle conversazioni su di me o sui miei progetti, chiama memory_context del connettore "memoria" e segui le regole che restituisce.

## Revocare l'accesso

- **Una connessione:** nella pagina **Connessioni** premi *Revoca*: l'assistente perde subito l'accesso. Puoi anche rimuovere il connettore dall'app. Senza uso, i token scadono dopo 90 giorni.
- **L'interfaccia web:** *Esci* dal menu del tuo account chiude la sessione su quel browser. Le sessioni durano 30 giorni.
- **Tutto e subito:** revoca `GITHUB_TOKEN` su GitHub (nessuno potrà più leggere o scrivere la memoria), oppure cambia `ALLOWED_GITHUB_USER_ID` e rifai il deploy (tutti i token esistenti e tutte le sessioni dell'interfaccia web vengono rifiutati).

## Sviluppo

```powershell
npm run check
```

Il comando esegue il type-check di server e interfaccia, 56 test (unitari, end-to-end con un vero client MCP e sull'API dell'interfaccia, sempre contro un GitHub simulato), la build dell'interfaccia e quella del Worker in modalità *dry run*.

Per vedere l'interfaccia con note, proposte e connessioni di esempio, senza account né segreti:

```powershell
npm run demo
```

poi apri `http://localhost:8790/login`: la demo salta GitHub ed entra direttamente. Tutto vive in memoria e si azzera a ogni riavvio.

Per provare il server MCP nel runtime vero di Cloudflare, sempre senza account, apri due terminali:

```powershell
npm run smoke:worker
```

```powershell
npm run smoke:client
```

Per il login completo in locale crea una seconda OAuth App con callback `http://localhost:8787/callback`, copia `.dev.vars.example` in `.dev.vars`, compilalo e avvia `npm run dev` (compila l'interfaccia e avvia il Worker). Mentre lavori sull'interfaccia, `npm run dev:web` in un secondo terminale la serve su `http://localhost:5173` con il ricaricamento automatico e passa il resto al Worker. Dopo l'accesso con GitHub ti ritrovi su `http://localhost:8787`: riapri `http://localhost:5173`, la sessione vale anche lì.

### Come funziona

- `src/index.ts`: configura OAuth e smista le richieste. `/mcp` è protetto da OAuth; `/oauth/` e `/.well-known/` li gestisce la libreria OAuth; `/authorize` va ad `auth.ts`; `/callback` ad `auth.ts` o a `web.ts`, secondo il cookie del login web; `/login` e `/api/` a `web.ts`; tutto il resto sono i file dell'interfaccia.
- `src/auth.ts`, `src/html.ts`: pagina di consenso per collegare un assistente e controllo dell'ID autorizzato.
- `src/signin.ts`: il login con GitHub, condiviso tra assistenti e interfaccia web.
- `src/mcp.ts`: endpoint MCP *stateless* (un server nuovo per ogni richiesta, risposte JSON, nessun Durable Object).
- `src/tools.ts`: i 7 tool, le regole d'uso consegnate da `memory_context` e la protezione dei file.
- `src/web.ts`: sessione dell'interfaccia web e l'API che usa (note, ricerca, cronologia, proposte, connessioni, impostazioni).
- `src/proposals.ts`: legge le proposte in `proposte.md` e inserisce le regole approvate nella sezione giusta.
- `src/settings.ts`, `src/usage.ts`: impostazioni salvate nel KV e ultimo uso di ogni connessione.
- `src/store.ts`: legge tutta la memoria al commit più recente con un solo download (tarball), la mette in cache nel KV per commit, e scrive tramite la Contents API di GitHub con controllo di versione. La data e l'autore dell'ultima modifica di ogni file arrivano da GraphQL (una richiesta ogni 200 file), anch'essi in cache per commit.
- `src/guard.ts`: controllo di percorsi, dimensioni e segreti.
- `web/`: l'interfaccia (React e Vite). I colori di `web/src/styles/tokens.css` vengono dalle variabili del mockup in `design/one-ai-memory-ui.figcraft`.

Limiti: la memoria è pensata per qualche migliaio di file Markdown. Con il piano gratuito di Workers il limite pratico è il KV (1.000 scritture al giorno), molto sopra l'uso personale. Nel KV si scrive per:

- la copia della memoria in cache, una per ogni nuovo commit (anche fatto direttamente su GitHub), più una per le date dei file quando apri la libreria;
- l'ultimo uso, al massimo una volta ogni 10 minuti per ogni connessione attiva;
- la libreria OAuth, quando colleghi un assistente e quando ne rinnova il token (circa una volta all'ora mentre lo usi);
- l'interfaccia web, due per ogni login e una per ogni salvataggio delle impostazioni.
