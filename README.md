# One AI Memory

Una sola memoria per tutti i tuoi assistenti AI: più account Claude, ChatGPT, Gemini CLI, Codex, Claude Code.

È un server MCP remoto su **Cloudflare Workers**. La memoria è una cartella di file **Markdown in un repository GitHub privato**: la puoi leggere, modificare a mano e aprire in Obsidian. Ogni modifica fatta da un'AI diventa un commit che dice quale connessione l'ha fatta (per esempio "via: Claude lavoro").

```
claude.ai (account 1) ─┐
claude.ai (account 2) ─┤                                  ┌─ GitHub OAuth (solo il tuo account)
ChatGPT ───────────────┼── OAuth ──▶ Worker /mcp ─────────┤
Gemini CLI / Codex ────┤                                  └─ repo privato "memoria" (Markdown)
Claude Code ───────────┘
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
- **`context.md` lo modifichi solo tu.** Il server rifiuta le modifiche delle AI (anche varianti come `Context.md`). Le AI propongono le nuove regole in `proposte.md` e `memory_context` mostra quante proposte aspettano la tua revisione. Tu sposti in `context.md` quelle che approvi, da GitHub, da Obsidian o da un clone locale. Con `PROTECTED_PATHS` in `wrangler.jsonc` puoi proteggere altri file o cartelle (per esempio `context.md, regole/`).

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

- **Un solo utente.** Il login avviene con GitHub e viene accettato solo l'ID numerico in `ALLOWED_GITHUB_USER_ID`. L'ID è un numero fisso: non cambia nemmeno se rinomini il tuo account.
- **Consenso per ogni app.** Ogni nuova connessione mostra una pagina di consenso con il nome dell'app, la destinazione dei token, il nome che dai alla connessione e i permessi (solo lettura, oppure lettura e scrittura). Pagina di consenso, cookie e `state` sono gestiti da [`@cloudflare/workers-oauth-provider`](https://github.com/cloudflare/workers-oauth-provider), la libreria ufficiale di Cloudflare. Contiene le protezioni richieste dalle specifiche MCP: niente framing, form non falsificabile, `state` legato al browser, PKCE.
- **Nessun token GitHub personale conservato.** Il token del login serve solo a leggere il tuo ID e viene revocato subito. Il server accede alla memoria con un token *fine-grained* limitato al solo repository della memoria.
- **Token cifrati.** Nel KV di Cloudflare i token sono salvati solo come hash e i dati della connessione sono cifrati.
- **Regole globali protette.** Nessuna connessione può modificare o cancellare `context.md` (o gli altri percorsi in `PROTECTED_PATHS`): un'AI non può cambiare le regole per tutte le altre.
- **Niente dati sensibili in memoria**, così se il repository venisse violato non uscirebbe nulla di sensibile. Il contenuto esiste in chiaro in due posti, il repository GitHub e la cache nel KV di Cloudflare. Il server rifiuta le scritture che contengono password, chiavi API, token, chiavi private, numeri di carta, IBAN o codici fiscali. Carte, IBAN e codici fiscali sono verificati con il loro checksum, per evitare falsi allarmi. I dati sensibili in forma libera (salute, dettagli privati di altre persone) non si possono riconoscere in modo affidabile: li vieta la regola che ogni assistente riceve da `memory_context` e dalle descrizioni dei tool. Il filtro vale per le scritture future; quello che è già nella cronologia git ci resta.
- **L'ultima parola è tua.** Quando il filtro blocca una scrittura, l'AI deve dirti cosa ha trovato e perché è rischioso. Se insisti, può ripetere la scrittura con `allow_sensitive: true`. Il commit registra «Sensitive-data check overridden at the user's request» e il tipo di dato, così resta traccia di ogni eccezione.
- **Percorsi controllati.** Sono ammessi solo file `.md`, senza `..`, senza cartelle nascoste e con un limite di 200 KB per file.
- **Poche dipendenze**, tutte con versione bloccata: SDK MCP ufficiale, libreria OAuth di Cloudflare, `zod` e `@cfworker/json-schema`.

## Installazione

Ti servono un account GitHub, un account Cloudflare (il piano gratuito basta) e Node 22 o superiore.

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

**In alternativa**, con Cloudflare collegato a GitHub (Workers Builds): carica questo repository su GitHub, importalo dalla dashboard (Workers & Pages → Create → Import a repository) e ogni push su `main` farà il deploy da solo. I tre segreti li imposti una volta sola, dalla dashboard o con `wrangler secret put`.

Aprendo `PUBLIC_URL` nel browser deve comparire la pagina «Server MCP attivo».

## Collegare gli assistenti

L'indirizzo è sempre `https://<il-tuo-worker>/mcp`. Alla prima connessione si apre la pagina di consenso: dai un nome riconoscibile (per esempio «Claude personale» o «Claude lavoro») e poi accedi con GitHub.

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

- **Una connessione:** rimuovi il connettore dall'app. Senza uso, i token scadono dopo 90 giorni.
- **Tutto e subito:** revoca `GITHUB_TOKEN` su GitHub (nessuno potrà più leggere o scrivere la memoria), oppure cambia `ALLOWED_GITHUB_USER_ID` e rifai il deploy (tutti i token esistenti vengono rifiutati).

## Sviluppo

```powershell
npm run check
```

Il comando esegue il type-check, 40 test (unitari e end-to-end con un vero client MCP contro un GitHub simulato) e la build del Worker in modalità *dry run*.

Per provare il server MCP nel runtime vero di Cloudflare, senza account né segreti, apri due terminali:

```powershell
npm run smoke:worker
```

```powershell
npm run smoke:client
```

Per il login completo in locale crea una seconda OAuth App con callback `http://localhost:8787/callback`, copia `.dev.vars.example` in `.dev.vars`, compilalo e avvia `npm run dev`.

### Come funziona

- `src/index.ts`: configura OAuth. `/mcp` è protetto, tutto il resto va ad `auth.ts`.
- `src/auth.ts`, `src/html.ts`: pagina di consenso, login GitHub, controllo dell'ID autorizzato.
- `src/mcp.ts`: endpoint MCP *stateless* (un server nuovo per ogni richiesta, risposte JSON, nessun Durable Object).
- `src/tools.ts`: i 7 tool, le regole d'uso consegnate da `memory_context` e la protezione dei file.
- `src/store.ts`: legge tutta la memoria al commit più recente con un solo download (tarball), la mette in cache nel KV per commit, e scrive tramite la Contents API di GitHub con controllo di versione.
- `src/guard.ts`: controllo di percorsi, dimensioni e segreti.

Limiti: la memoria è pensata per qualche migliaio di file Markdown. Con il piano gratuito di Workers il limite pratico è il KV (1.000 scritture al giorno), molto sopra l'uso personale.
