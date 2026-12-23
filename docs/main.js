/*
 * One AI Memory, the website: language (English or Italian), theme (light or dark) and the
 * page's animations, as the "Sito · Movimento" page of design/one-ai-memory-ui.figcraft describes
 * them. What is drawn (galleries, shaft, stars, the horizon) comes from earth.js, loaded before.
 * Loaded in <head> on purpose: it sets the theme and the language before the first paint.
 * The English text lives in the HTML, so the page reads fine without JavaScript; the Italian
 * text is below, next to the English of the few texts this script writes itself.
 * Nothing leaves the browser: the two choices stay in localStorage.
 */
(function () {
  "use strict";

  var root = document.documentElement;
  var LANG_KEY = "one-ai-memory-landing:lang";
  var THEME_KEY = "one-ai-memory-landing:theme";
  // The colour of the browser's own bar, as each page gives it for the two themes: the sky on the
  // home page, the ground on install.html.
  var CANVAS = {};
  each(document.querySelectorAll('meta[name="theme-color"]'), function (meta) {
    CANVAS[/dark/.test(meta.getAttribute("media")) ? "dark" : "light"] = meta.getAttribute("content");
  });

  var IT = {
    "meta.title": "One AI Memory · Una sola memoria per tutti i tuoi assistenti AI",
    "meta.description":
      "Una sola memoria per Claude, ChatGPT, Codex, Cursor, Gemini e gli altri assistenti AI: note che restano tue, nel tuo GitHub privato, su un server tuo. Gratis, open source, si installa in tre minuti.",
    "skip": "Vai al contenuto",
    "lang.label": "Lingua",
    "theme.label": "Tema scuro",
    "nav.label": "Sezioni",
    "nav.how": "Come funziona",
    "nav.who": "Per chi è",
    "nav.privacy": "Privacy",
    "nav.faq": "Domande",
    "bar.install": "Installa",

    "hero.title1": "Dillo a un'AI.",
    "hero.title2": "Lo sanno tutte.",
    "hero.lede":
      "Claude, ChatGPT, Codex, Cursor e gli altri condividono una sola memoria: le tue preferenze, le tue regole, a che punto è ogni progetto. Apri una nuova chat in qualsiasi app: sa già tutto.",
    "hero.free": "Gratis",
    "hero.private": "Privata, nel tuo GitHub",
    "hero.open": "Open source",
    "hero.see": "Vedilo all'opera",
    "cta.button": "Installa in 3 minuti",
    "cta.newTab": "(si apre Cloudflare in una nuova scheda)",
    "cta.note":
      'Servono solo un account <a href="https://github.com/signup" target="_blank" rel="noopener">GitHub</a> e uno <a href="https://dash.cloudflare.com/sign-up" target="_blank" rel="noopener">Cloudflare</a>.',
    "cta.code": "Guarda il codice su GitHub",
    "cta.star": "Metti una stella su GitHub",

    // install.html: the guide to Cloudflare's form
    "ig.meta.title": "Installazione · One AI Memory",
    "ig.meta.description": "Prima di andare su Cloudflare: le tre cose da fare nel suo modulo, e cosa succede dopo.",
    "ig.eyebrow": "Installazione",
    "ig.title": "Prima di andare su Cloudflare",
    "ig.lede": "Il modulo di Cloudflare sembra lungo, ma lì fai solo tre cose. Tieni questa pagina aperta accanto.",
    "ig.filled": "Già compilato: lascia così",
    "ig.form.username": "il tuo nome utente GitHub",
    "ig.figure": "Il disegno del modulo di Cloudflare: i tre punti dove agire sono numerati da 1 a 3, il resto è già compilato.",
    "ig.steps.title": "Tre cose da fare",
    "ig.s1.title": "Scegli il tuo account GitHub",
    "ig.s1.text": "Sotto <strong>Git account</strong> scegli il tuo account GitHub. La prima volta non c'è ancora: premi <strong>New GitHub connection</strong> e autorizza Cloudflare su GitHub. Cloudflare apre poi una pagina che ti chiede di scegliere un repository: non sceglierne nessuno; torna qui, premi di nuovo <strong>Continua su Cloudflare</strong> e scegli il tuo account.",
    "ig.s2.title": "Scrivi il tuo nome utente GitHub",
    "ig.s2.text": "Nel campo <strong>OWNER_GITHUB_LOGIN</strong>. Solo quell'account potrà installare e aprire la memoria.",
    "ig.s3.title": "Premi Deploy",
    "ig.s3.text": "Il resto è già compilato: lascialo così. Rendere privata la copia del progetto è una tua scelta: funziona in entrambi i casi.",
    "ig.next.title": "Cosa succede dopo",
    "ig.next.1": "Cloudflare copia il progetto nel tuo GitHub e prepara il tuo server: un paio di minuti.",
    "ig.next.2": "Ti mostra un indirizzo che finisce in <strong>.workers.dev</strong>: aprilo.",
    "ig.next.3": "L'installazione guidata ti accompagna in quattro passi: collega GitHub, crea la memoria, presentati, collega i tuoi assistenti.",
    "ig.continue": "Continua su Cloudflare",
    "ig.keepOpen": "Si apre in una nuova scheda: tieni questa pagina aperta accanto.",
    "ig.back": "Torna alla pagina principale",

    // A. the opening
    "live.alt":
      "Illustrazione: Claude, ChatGPT e Codex scrivono a turno nella stessa nota della tua memoria, e ogni modifica viene salvata con chi l'ha fatta.",
    "live.saving": "scrive…",
    "live.summary": "Il sito portfolio, fatto con Astro.",
    "live.via": "via: ChatGPT",
    "live.recent": "Modifiche recenti",
    "writer.claudeWork": "Claude lavoro",
    "works.label": "Funziona con",
    "ai.other": "Zed, Warp, Raycast, Devin…",

    // B. the difference
    "diff.eyebrow": "La differenza",
    "diff.title": "Basta ricominciare da zero",
    "diff.lede": "La stessa richiesta in una nuova chat, una settimana dopo.",
    "diff.without": "Senza One AI Memory",
    "diff.with": "Con One AI Memory",
    "diff.ctx": "nuova chat, una settimana dopo",
    "diff.user": "Riprendiamo il sito web.",
    "diff.without.answer": "Certo! Prima raccontami: che framework usa, dov'è ospitato e cosa resta da fare?",
    "diff.again": "…e rispieghi tutto da capo.",
    "diff.reading": "Legge la tua memoria…",
    "diff.read": "Ha letto la tua memoria",
    "diff.with.answer":
      "Riprendo da martedì su Claude: ora tocca al modulo di contatto. Come dicono le tue regole, uso pnpm e faccio il deploy solo dal branch main.",
    "diff.knows": "Sa già tutto.",

    // C. see it work
    "see.eyebrow": "In pratica",
    "see.title": "Vedilo all'opera",
    "see.lede":
      "Ecco il viaggio di una regola: da Claude, nella tua memoria, fino a ChatGPT in una chat successiva.",
    "see.tag": "Esempio illustrativo",
    "see.you": "Tu:",
    "see.c.ctx": "account di lavoro",
    "see.c.user": "Da ora in poi in questo progetto usiamo pnpm.",
    "see.c.wrote": "Ha scritto nella tua memoria",
    "see.c.answer": "Fatto. L'ho salvato in progetti/sito-web.md, così lo trovano anche gli altri assistenti.",
    "see.c.composer": "Rispondi a Claude…",
    "see.m.path": "progetti/sito-web.md",
    "see.m.title": "Sito web",
    "see.m.rules": "Regole del progetto",
    "see.m.r1": "Fai il deploy solo dal branch main.",
    "see.m.r2": "Le immagini vanno in public/img.",
    "see.m.r3": "Usa pnpm, non npm.",
    "see.m.new": "nuova",
    "see.m.via": "via: Claude lavoro · Claude",
    "see.m.when": "adesso",
    "see.g.ctx": "più tardi, nuova chat",
    "see.g.user": "Installa le dipendenze.",
    "see.g.answer": "La tua memoria dice che questo progetto usa pnpm, non npm, quindi il comando da lanciare è questo:",
    "see.g.copy": "Copia",
    "see.g.composer": "Scrivi a ChatGPT…",
    "see.steps": "I passi dell'esempio",
    "see.s1": "Lo dici a Claude una volta",
    "see.s2": "Viene salvato nella tua memoria",
    "see.s3": "ChatGPT lo ritrova più tardi",
    "loop.pause": "Pausa",
    "loop.resume": "Riprendi",

    // D. every change, signed
    "inks.eyebrow": "Ogni modifica, firmata",
    "inks.title": "Ogni assistente scrive con il suo inchiostro",
    "inks.lede":
      "Ogni modifica dice chi l'ha fatta, da quale app e quando. Leggi la cronologia, confronta le versioni, annulla quello che non ti piace.",
    "inks.p1": "Ogni versione resta nel tuo GitHub",
    "inks.p2": "«via: Claude lavoro · Claude» su ogni modifica",
    "inks.p3": "Annulli qualsiasi modifica in due clic",
    "inks.today": "Oggi",
    "inks.modified": "· modificata",
    "inks.hunk": "@@ Stato",
    "inks.removed": "Tolto:",
    "inks.added": "Aggiunto:",
    "inks.del": "Il modulo di contatto è in corso.",
    "inks.add": "Il modulo di contatto è finito e testato.",
    "inks.same": "Prossimo passo: la sezione blog.",
    "inks.open": "Apri la nota",
    "inks.undo": "Annulla questa modifica",
    "inks.undoConfirm": "Clicca di nuovo per annullarla",
    "inks.undone": "Annullata",
    "inks.undoneNote": "Modifica annullata. Qui è solo una prova: non è cambiato niente, e tra poco torna com'era.",
    "feed.pnpm": "Aggiunge la regola su pnpm",
    "feed.status": "Aggiorna lo stato del progetto",
    "feed.ci": "Annota perché il test CI fallisce",
    "feed.deploy": "Aggiunge la checklist del deploy",
    "feed.release": "Salva la checklist del rilascio",

    // E. you stay in charge
    "decide.eyebrow": "Decidi tu",
    "decide.title": "Le regole che contano aspettano il tuo OK",
    "decide.lede":
      "Gli assistenti possono proporre una regola per tutti o una modifica a una nota protetta. Non cambia niente finché non approvi.",
    "decide.p1": "Approvi, modifichi o scarti ogni proposta",
    "decide.p2": "Le note protette cambiano solo con il tuo OK",
    "decide.p3": "Password e chiavi vengono fermate prima di essere salvate",
    "decide.proposes": "propone una regola globale",
    "decide.when": "oggi, 10:42",
    "decide.quote": "«Prima di eliminare un file, chiedimelo sempre.»",
    "decide.context": "Quando: sempre · Perché: l'hai chiesto due volte questa settimana",
    "decide.preview": "Così diventerà context.md › Regole",
    "decide.r1": "Sii conciso: prima la risposta, poi i dettagli.",
    "decide.r2":
      "Prima di eliminare un file, chiedimelo sempre. Quando: sempre. Perché: l'hai chiesto due volte questa settimana.",
    "decide.original": "Testo originale della proposta",
    "decide.originalText": "D'ora in poi chiedimi prima di eliminare qualsiasi file.",
    "decide.keyApprove": "approva ·",
    "decide.keyDiscard": "scarta",
    "decide.discard": "Scarta",
    "decide.edit": "Modifica",
    "decide.approve": "Approva",
    "decide.rule": "Prima di eliminare un file, chiedimelo sempre.",
    "decide.approvedLabel": "Approvata adesso",
    "decide.approvedMeta": "oggi, 10:43 · ora in context.md › Regole",
    "decide.discardedLabel": "Scartata adesso",
    "decide.discardedMeta": "In context.md non è cambiato niente",
    "decide.editingLabel": "Modifichi la proposta",
    "decide.editingMeta": "Cambia le parole, poi approva.",

    // who it's for
    "who.eyebrow": "Per chi è",
    "who.title": "Fa per te?",
    "who.lede": "Sì, se usi più di un assistente AI e non ne puoi più di ripeterti.",
    "who.write.title": "Scrivi, studi o pianifichi con l'AI",
    "who.write.text":
      "Il tuo stile, le tue fonti e il lavoro in corso ti seguono in ChatGPT, Claude o Gemini, senza incollarli ogni volta.",
    "who.clients.title": "Segui più clienti e progetti",
    "who.clients.text":
      "Ognuno tiene le sue regole e a che punto è, pronto in qualsiasi chat. Basta rispiegare il brief da capo.",
    "who.code.title": "Programmi con più di un assistente",
    "who.code.text":
      "Claude Code, Cursor, Codex: le tue convenzioni e i prossimi passi di ogni progetto ti seguono dall'uno all'altro.",
    "who.phone.title": "Usi l'AI sul telefono e alla scrivania",
    "who.phone.text": "ChatGPT quando sei in giro, Claude alla scrivania: sanno entrambi le stesse cose di te.",
    "who.not.title": "Probabilmente non fa per te se…",
    "who.not.text":
      "ti serve una memoria condivisa da un team, un servizio di memoria per gli agenti che stai costruendo, o uno strumento che registra da solo ogni chat. Qui sono i tuoi assistenti a salvare ciò che conta, seguendo le regole che dai loro.",

    // F. how it works
    "how.eyebrow": "Installazione",
    "how.title": "Come funziona",
    "how.lede": "Tre passi. Niente da installare sul computer, nessun token o chiave da copiare.",
    "art1.value": "mario-rossi",
    "how.s1.title": "Premi il pulsante",
    "how.s1.text":
      "Si apre Cloudflare: copia il progetto nel tuo GitHub e crea il tuo server. Ti chiede una cosa sola, il tuo nome utente GitHub: solo quell'account potrà entrare.",
    "art2.url": "one-ai-memory.tuo-nome.workers.dev",
    "art2.s1": "Collega GitHub",
    "art2.s2": "Crea la memoria",
    "art2.s3": "Presentati",
    "art2.s4": "Collega gli assistenti",
    "how.s2.title": "Apri il tuo indirizzo",
    "how.s2.text":
      "Alla fine Cloudflare ti mostra un indirizzo che finisce con .workers.dev. Aprilo: l'installazione guidata crea la tua app e il repository privato della memoria, poi ti chiede come ti chiami e quali sono le tue regole.",
    "art3.connected": "Collegato",
    "how.s3.title": "Collega gli assistenti",
    "how.s3.text":
      "Claude con un clic. Per gli altri c'è un pulsante di installazione, un comando pronto da copiare o qualche passo guidato. Scegli tu se ognuno può anche scrivere.",
    "how.resume": "Ti fermi a metà? Riapri il tuo indirizzo e riparti da dove eri.",

    // trust
    "trust.eyebrow": "Privacy",
    "trust.title": "Perché fidarsi",
    "trust.lede": "La memoria è tua in ogni senso: dove sta, chi la legge, cosa ci finisce dentro.",
    "trust.repo.title": "Nel tuo GitHub, privata",
    "trust.repo.text":
      "Le note sono semplici file di testo in un repository privato del tuo GitHub: le leggi, le modifichi, le apri in Obsidian. Un repository pubblico viene rifiutato.",
    "trust.commit.title": "Ogni modifica resta",
    "trust.commit.text":
      "Ognuna dice da dove arriva, per esempio «via: Claude lavoro · Claude». La cronologia conserva ogni versione, e puoi annullare qualsiasi modifica.",
    "trust.server.title": "Il server è sul tuo Cloudflare",
    "trust.server.text":
      "Gira sul tuo account, non su quello di qualcun altro. Il progetto non ha un server suo da cui passano le tue note, e non c'è nessun abbonamento.",
    "trust.owner.title": "Entri solo tu",
    "trust.owner.text":
      "Solo il tuo account GitHub può aprire la memoria e collegare un assistente. Ogni collegamento chiede il tuo consenso, e lo revochi con un clic.",
    "trust.sensitive.title": "Niente dati sensibili",
    "trust.sensitive.text":
      "Password, chiavi API, token, numeri di carta, IBAN e codici fiscali vengono bloccati prima di finire in memoria. L'ultima parola è tua.",
    "trust.open.title": "Open source",
    "trust.open.text":
      'Il codice è pubblico, con licenza MIT: puoi leggere cosa fa, verificarlo e migliorarlo, <a href="https://github.com/AndrianLeah/one-ai-memory">su GitHub</a>.',

    // questions
    "faq.eyebrow": "Domande",
    "faq.title": "Domande frequenti",
    "faq.readme":
      'Il <a href="https://github.com/AndrianLeah/one-ai-memory#readme">README</a> su GitHub spiega il resto, compresa l\'installazione manuale.',
    "faq.why.q": "In cosa è diverso dalla memoria di ChatGPT o di Claude?",
    "faq.why.a":
      "La memoria di ogni app resta dentro quell'app: quello che ricorda ChatGPT, Claude non lo sa, e un assistente nel tuo editor di codice parte da zero. Qui tutti gli assistenti condividono la stessa memoria, ed è tua: puoi leggere e correggere ogni nota, approvi tu le regole e decidi cosa può cambiare ogni assistente.",
    "faq.apps.q": "Con quali assistenti funziona?",
    "faq.apps.a":
      "Claude (sul web, sul computer e sul telefono), ChatGPT, Codex, Claude Code, Cursor, Grok Build, VS Code con Copilot, Gemini CLI, Antigravity e LM Studio, e ogni altra app che si collega ai server MCP sul web, come Zed, Warp, Raycast o Devin. Tutti ricevono le stesse regole, nello stesso modo. Con ChatGPT il collegamento completo c'è sui piani Business, Enterprise ed Edu.",
    "faq.cost.q": "Quanto costa?",
    "faq.cost.a":
      "Niente. One AI Memory è gratuito e open source, e per l'uso personale bastano i piani gratuiti di GitHub e di Cloudflare.",
    "faq.data.q": "Dove finiscono i miei dati?",
    "faq.data.a":
      "Le note stanno nel tuo repository GitHub privato. Il tuo account Cloudflare tiene una copia per andare più veloce, i collegamenti (con le chiavi conservate al sicuro) e, con la ricerca per significato attiva, quello che l'AI di Cloudflare ricava dalle tue note, in quello stesso account. Non c'è nessun altro server in mezzo: le note arrivano solo agli assistenti che colleghi tu, quando le leggono.",
    "faq.meaning.q": "Trova una nota anche se la chiedo con altre parole?",
    "faq.meaning.a":
      "Sì. Oltre a cercare le parole che usi, cerca per significato: chiedi con altre parole, o in un'altra lingua, e la nota giusta viene fuori lo stesso. Usa l'AI di Cloudflare nel tuo account, è gratis per l'uso personale, e la puoi spegnere nelle Impostazioni.",
    "faq.accounts.q": "Ho due account Claude: si può?",
    "faq.accounts.a":
      "Sì. Colleghi ogni account una volta, con un nome diverso, per esempio «Claude lavoro» e «Claude personale». Usano la stessa memoria, e ogni modifica dice da quale account arriva.",
    "faq.write.q": "Posso scrivere le note anche io?",
    "faq.write.a":
      "Certo. Dall'interfaccia web, anche dal telefono, oppure direttamente su GitHub, in Obsidian o in qualsiasi editor: sono normali file Markdown. Le regole che valgono per tutti le cambi solo tu: gli assistenti possono proporle, e tu le approvi o le scarti.",
    "faq.skills.q": "Devo saper programmare?",
    "faq.skills.a":
      "No. Premi il pulsante, scrivi il tuo nome utente GitHub e segui l'installazione guidata. Per collegare gli assistenti che vivono nel terminale, come Codex o Claude Code, incolli un comando che trovi già pronto.",
    "faq.uninstall.q": "Come lo disinstallo?",
    "faq.uninstall.a":
      "Su GitHub, in Settings → Applications → Installed GitHub Apps, disinstalla l'app della memoria: da quel momento nessun assistente può più leggerla o scriverla. Poi elimina il tuo server (il Worker che si chiama one-ai-memory) dalla dashboard di Cloudflare e, se vuoi, l'app stessa da Settings → Developer settings → GitHub Apps. Il repository con le tue note resta tuo: tienilo o eliminalo, come la copia del progetto che Cloudflare ha creato nel tuo GitHub.",
    "faq.terminal.q": "Preferisco installarlo dal terminale",
    "faq.terminal.a":
      'Clona il repository e, con Node 22.18 o più recente, esegui <code>npm install</code> e poi <code>npm run setup</code>. I <a href="https://github.com/AndrianLeah/one-ai-memory/blob/main/TECHNICAL.md#manual-installation">dettagli tecnici</a> spiegano anche l\'installazione manuale.',

    // the invitation and the footer
    "end.title": "Bastano tre minuti",
    "end.motto": "Come uno scoiattolo, mette da parte ciò che conta e lo ritrova quando serve.",
    "end.need":
      'Gratis: servono solo un account <a href="https://github.com/signup" target="_blank" rel="noopener">GitHub</a> e uno <a href="https://dash.cloudflare.com/sign-up" target="_blank" rel="noopener">Cloudflare</a>.',
    "end.star": "Se ti è utile, una stella su GitHub aiuta altre persone a trovarlo.",
    "footer.by": "Creato da Andrian Leah",
    "footer.license": "Licenza MIT",
    "footer.note": "Nessun tracciamento.",

    // Written by this script (see EN below).
    "feed.now": "adesso",
    "feed.minutes": "{n} minuti fa"
  };

  // The English of the texts this script writes itself: the memory's recent changes and the
  // undo note.
  var EN = {
    "writer.claudeWork": "Claude work",
    "writer.chatgpt": "ChatGPT",
    "writer.codex": "Codex",
    "writer.claudeCode": "Claude Code",
    "feed.pnpm": "Adds the rule on pnpm",
    "feed.status": "Updates the project status",
    "feed.ci": "Notes why the CI test fails",
    "feed.deploy": "Adds the deploy checklist",
    "feed.release": "Saves the release checklist",
    "feed.now": "just now",
    "feed.minutes": "{n} minutes ago",
    "inks.undoneNote": "Change undone. This is only a try-out: nothing was changed, and it comes back in a moment."
  };

  function has(dict, key) {
    return Object.prototype.hasOwnProperty.call(dict, key);
  }

  // A text written by this script, in the current language (names fall back to English).
  function t(key) {
    if (lang === "it" && has(IT, key)) return IT[key];
    return has(EN, key) ? EN[key] : "";
  }

  function load(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function save(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (error) {
      /* Private window or blocked storage: the choice lasts for this page only. */
    }
  }

  function each(list, fn) {
    for (var i = 0; i < list.length; i++) fn(list[i], i);
  }

  // The drawings of earth.js; without them (a file that did not load) the page works the same.
  var earth = window.oneAiMemoryEarth || null;

  function later(fn, ms) {
    return window.setTimeout(fn, ms);
  }

  /* ---- theme ------------------------------------------------------------------------------ */

  var darkQuery = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  function chosenTheme() {
    var value = root.getAttribute("data-theme");
    return value === "light" || value === "dark" ? value : null;
  }

  function currentTheme() {
    return chosenTheme() || (darkQuery && darkQuery.matches ? "dark" : "light");
  }

  function syncTheme() {
    var theme = currentTheme();
    each(document.querySelectorAll("[data-theme-toggle]"), function (toggle) {
      toggle.setAttribute("aria-pressed", String(theme === "dark"));
    });
    if (chosenTheme()) {
      each(document.querySelectorAll('meta[name="theme-color"]'), function (meta) {
        meta.setAttribute("content", CANVAS[theme]);
      });
    }
  }

  var storedTheme = load(THEME_KEY);
  if (storedTheme === "light" || storedTheme === "dark") root.setAttribute("data-theme", storedTheme);

  /* ---- language --------------------------------------------------------------------------- */

  function preferredLang() {
    var stored = load(LANG_KEY);
    if (stored === "it" || stored === "en") return stored;
    var list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""];
    for (var i = 0; i < list.length; i++) {
      var code = String(list[i] || "").toLowerCase();
      if (code === "it" || code.indexOf("it-") === 0) return "it";
      if (code === "en" || code.indexOf("en-") === 0) return "en";
    }
    // Neither Italian nor English among the browser's languages: English, the page's own language.
    return "en";
  }

  var lang = preferredLang();
  root.setAttribute("lang", lang);
  root.classList.add("js");
  if (lang !== "en") root.classList.add("i18n-pending");

  // The English of every translatable element, read from the page once.
  var english = [];
  // Parts of the page that write their own text and repaint when the language changes.
  var onLang = [];

  function collect() {
    each(document.querySelectorAll("[data-i18n], [data-i18n-html], [data-i18n-attr]"), function (el) {
      var entry = { el: el, attrs: [] };
      if (el.hasAttribute("data-i18n")) {
        entry.textKey = el.getAttribute("data-i18n");
        entry.text = el.textContent;
      }
      if (el.hasAttribute("data-i18n-html")) {
        entry.htmlKey = el.getAttribute("data-i18n-html");
        entry.html = el.innerHTML;
      }
      if (el.hasAttribute("data-i18n-attr")) {
        each(el.getAttribute("data-i18n-attr").split(";"), function (pair) {
          var parts = pair.split(":");
          var name = (parts[0] || "").trim();
          var key = (parts[1] || "").trim();
          if (name && key) entry.attrs.push({ name: name, key: key, value: el.getAttribute(name) || "" });
        });
      }
      english.push(entry);
    });
  }

  function translated(key, fallback, next) {
    if (next === "en") return fallback;
    if (has(IT, key)) return IT[key];
    if (window.console) console.warn("[one-ai-memory] missing Italian text: " + key);
    return fallback;
  }

  function applyLang(next) {
    lang = next;
    root.setAttribute("lang", next);
    each(english, function (entry) {
      if (entry.textKey) entry.el.textContent = translated(entry.textKey, entry.text, next);
      // Only the constant strings above and the page's own markup ever go through innerHTML.
      if (entry.htmlKey) entry.el.innerHTML = translated(entry.htmlKey, entry.html, next);
      each(entry.attrs, function (attr) {
        entry.el.setAttribute(attr.name, translated(attr.key, attr.value, next));
      });
    });
    each(document.querySelectorAll("[data-set-lang]"), function (button) {
      button.setAttribute("aria-pressed", String(button.getAttribute("data-set-lang") === next));
    });
    each(onLang, function (repaint) {
      repaint();
    });
  }

  /* ---- motion: shared pieces -------------------------------------------------------------- */

  var motionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var canObserve = "IntersectionObserver" in window;

  function reducedMotion() {
    return !!(motionQuery && motionQuery.matches);
  }

  // True when enough of a block is on screen: a share of it, or half the screen for tall blocks.
  function onScreen(entry, share) {
    if (!entry.isIntersecting) return false;
    return entry.intersectionRatio >= share || entry.intersectionRect.height >= window.innerHeight * 0.5;
  }

  var THRESHOLDS = [0, 0.1, 0.2, 0.25, 0.3, 0.4, 0.5];

  // Calls fn once, the first time `share` of the element is on screen (sections start at 40%).
  function whenSeen(el, share, fn) {
    if (!canObserve) {
      fn();
      return;
    }
    var observer = new IntersectionObserver(
      function (entries) {
        each(entries, function (entry) {
          if (!onScreen(entry, share)) return;
          observer.disconnect();
          fn();
        });
      },
      { threshold: THRESHOLDS }
    );
    observer.observe(el);
  }

  // The drawings of the steps and install.html: each [data-reveal] block gets .is-visible once, when enough of it shows.
  function setupReveals() {
    each(document.querySelectorAll("[data-reveal]"), function (block) {
      whenSeen(block, parseFloat(block.getAttribute("data-reveal")) || 0.4, function () {
        block.classList.add("is-visible");
      });
    });
  }

  /*
   * A loop that runs only while it is on screen, the tab is visible, motion is welcome, the
   * pointer is not on it and the visitor has not pressed Pause. Otherwise its element gets
   * .is-paused. The Pause button reads "Pause" or "Resume" (data-paused shows the second).
   */
  function makeLoop(el, button, hooks) {
    var wanted = true;
    var held = false;
    var inView = !canObserve;

    function running() {
      return wanted && !held && inView && !document.hidden && !reducedMotion();
    }

    function sync() {
      var run = running();
      el.classList.toggle("is-paused", !run);
      if (run) hooks.run();
      else hooks.stop();
    }

    function paint() {
      if (!button) return;
      if (wanted) button.removeAttribute("data-paused");
      else button.setAttribute("data-paused", "");
    }

    function setWanted(next) {
      wanted = next;
      paint();
      sync();
    }

    if (button) {
      button.addEventListener("click", function () {
        setWanted(!wanted);
      });
    }

    if (!inView) {
      new IntersectionObserver(
        function (entries) {
          inView = onScreen(entries[entries.length - 1], 0.25);
          sync();
        },
        { threshold: THRESHOLDS }
      ).observe(el);
    }

    paint();
    sync();
    return {
      sync: sync,
      running: running,
      setWanted: setWanted,
      hold: function (next) {
        held = next;
        sync();
      }
    };
  }

  // Runs fn now, once the fonts are in, after a change of language and whenever el's width
  // changes: for parts that reserve the room their largest state needs.
  function onWidth(el, fn) {
    var width = el.getBoundingClientRect().width;
    if ("ResizeObserver" in window) {
      new ResizeObserver(function () {
        var next = el.getBoundingClientRect().width;
        if (Math.abs(next - width) < 0.5) return;
        width = next;
        fn();
      }).observe(el);
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fn);
    onLang.push(fn);
    fn();
  }

  // A countdown that can stop and go on from where it was.
  function makeTimer(fn) {
    var id = 0;
    var due = 0;
    var left = 0;
    return {
      start: function (ms) {
        window.clearTimeout(id);
        left = ms;
        due = Date.now() + ms;
        id = later(function () {
          id = 0;
          left = 0;
          fn();
        }, ms);
      },
      pause: function () {
        if (!id) return;
        window.clearTimeout(id);
        id = 0;
        left = Math.max(0, due - Date.now());
      },
      resume: function () {
        if (id || !left) return;
        this.start(left);
      },
      clear: function () {
        window.clearTimeout(id);
        id = 0;
        left = 0;
      },
      active: function () {
        return !!id;
      }
    };
  }

  /* ---- the memory: many assistants, one note -------------------------------------------------- */

  // Three turns of 4 s: Claude updates the status, ChatGPT adds the rule, Codex the checklist.
  // Each row: [subject, writer, ink, minutes ago]; three rows in every turn. Step 1 is the page's
  // static picture.
  var TURNS = [
    [["status", "claudeWork", "claude", 0], ["ci", "codex", "codex", 14], ["release", "claudeCode", "code", 26]],
    [["pnpm", "chatgpt", "chatgpt", 0], ["status", "claudeWork", "claude", 4], ["ci", "codex", "codex", 18]],
    [["deploy", "codex", "codex", 0], ["pnpm", "chatgpt", "chatgpt", 4], ["status", "claudeWork", "claude", 8]]
  ];
  var TURN_MS = 4000;
  var ROUNDS = 3;
  var WRITERS = ["claude", "chatgpt", "codex"];
  var TRAVEL_MS = 600; // the light, from the entrance to the memory

  function setupScene(scene) {
    var list = scene.querySelector("[data-changes]");
    var step = 1;
    var turns = 0;
    var begun = false;
    var timer = makeTimer(next);

    function el(tag, className) {
      var node = document.createElement(tag);
      node.className = className;
      return node;
    }

    function setRow(item, row) {
      item.setAttribute("data-msg", row[0]);
      item.setAttribute("data-who", row[1]);
      item.setAttribute("data-ink", row[2]);
      item.setAttribute("data-age", String(row[3]));
    }

    function makeRow(row) {
      var item = el("li", "change");
      var clip = el("div", "change-clip");
      var line = el("div", "change-row");
      var text = el("span", "change-text");
      text.appendChild(el("span", "change-subject"));
      text.appendChild(el("span", "change-meta"));
      line.appendChild(el("span", "change-ink"));
      line.appendChild(text);
      clip.appendChild(line);
      item.appendChild(clip);
      setRow(item, row);
      return item;
    }

    // The rows' texts in the current language.
    function paint() {
      each(list.children, function (item) {
        var age = Number(item.getAttribute("data-age"));
        item.querySelector(".change-subject").textContent = t("feed." + item.getAttribute("data-msg"));
        item.querySelector(".change-meta").textContent =
          t("writer." + item.getAttribute("data-who")) + " · " + (age ? t("feed.minutes").replace("{n}", age) : t("feed.now"));
      });
    }

    function build(rows) {
      while (list.firstChild) list.removeChild(list.firstChild);
      each(rows, function (row) {
        list.appendChild(makeRow(row));
      });
      paint();
    }

    // The list keeps the height of its tallest turn, so the chamber, and the page, never move.
    function reserve() {
      list.style.minHeight = "";
      var tallest = 0;
      each(TURNS, function (rows) {
        build(rows);
        tallest = Math.max(tallest, list.offsetHeight);
      });
      build(TURNS[step]);
      list.style.minHeight = tallest + "px";
    }

    // Who writes lights up at once; the change comes in when the light has reached the memory.
    function send(next) {
      step = next;
      scene.setAttribute("data-writer", WRITERS[next]);
      if (earth) earth.save(WRITERS[next], TRAVEL_MS);
      later(function () {
        if (step === next) show(next);
      }, TRAVEL_MS);
    }

    function show(next) {
      scene.setAttribute("data-step", String(next));
      var rows = TURNS[next];
      if (next === 0) {
        // A new round: the list starts again, under a quick fade.
        list.classList.add("is-swapping");
        later(function () {
          build(rows);
          list.classList.remove("is-swapping");
        }, 150);
        return;
      }
      // The new change comes in at the top; the others move down and get older; the last goes.
      var fresh = makeRow(rows[0]);
      fresh.classList.add("is-entering");
      list.insertBefore(fresh, list.firstChild);
      each(list.children, function (item, i) {
        if (i === 0) return;
        if (i < rows.length) setRow(item, rows[i]);
        else item.classList.add("is-leaving");
      });
      paint();
      later(function () {
        each(list.querySelectorAll(".is-leaving"), function (item) {
          list.removeChild(item);
        });
        fresh.classList.remove("is-entering");
      }, 320);
    }

    function next() {
      turns++;
      send((step + 1) % TURNS.length);
      // Three rounds, then it rests on ChatGPT's turn, the page's static picture.
      if (turns < ROUNDS * TURNS.length) timer.start(TURN_MS);
    }

    var loop = makeLoop(scene, null, {
      run: function () {
        if (turns >= ROUNDS * TURNS.length || timer.active()) return;
        if (begun) {
          timer.resume();
          return;
        }
        begun = true;
        timer.start(TURN_MS);
      },
      stop: function () {
        timer.pause();
      }
    });
    scene.addEventListener("mouseenter", function () {
      loop.hold(true);
    });
    scene.addEventListener("mouseleave", function () {
      loop.hold(false);
    });

    onWidth(scene, reserve);

    return {
      loop: loop,
      motionChanged: function () {
        if (reducedMotion()) {
          timer.clear();
          turns = ROUNDS * TURNS.length;
          scene.setAttribute("data-step", "1");
          scene.setAttribute("data-writer", WRITERS[1]);
          step = 1;
          build(TURNS[1]);
        }
        loop.sync();
      }
    };
  }

  /* ---- the difference: who starts from zero and who already knows ------------------------ */

  function setupDiff(grid) {
    if (reducedMotion() || !canObserve) return;
    var without = grid.querySelector(".diff-without");
    var withIt = grid.querySelector(".diff-with");
    var typingAnswer = withIt.querySelector("[data-type-words]");
    grid.setAttribute("data-play", "");

    function shown(el, on) {
      if (el) el.classList.toggle("is-shown", on !== false);
    }

    // The answer writes itself a word every 40 ms. A change of language mid-way rewrites the
    // text whole, which simply ends the typing.
    function typeWords(el, done) {
      var text = el.textContent;
      while (el.firstChild) el.removeChild(el.firstChild);
      each(text.split(/(\s+)/), function (part) {
        if (/^\s*$/.test(part)) {
          el.appendChild(document.createTextNode(part));
          return;
        }
        var word = document.createElement("span");
        word.className = "word";
        word.textContent = part;
        el.appendChild(word);
      });
      var words = el.querySelectorAll(".word");
      var i = 0;
      (function tick() {
        if (!el.contains(words[0])) return done();
        if (i > 0) words[i - 1].classList.remove("is-last");
        if (i < words.length) {
          words[i++].classList.add("is-shown", "is-last");
          later(tick, 40);
          return;
        }
        el.textContent = text;
        done();
      })();
    }

    whenSeen(grid, 0.4, function () {
      shown(without.querySelector(".bubble"));
      shown(withIt.querySelector(".bubble"));
      var tool = withIt.querySelector(".tool");
      later(function () {
        shown(without.querySelector(".typing"));
        tool.classList.add("is-reading");
        shown(tool);
      }, 300);
      later(function () {
        tool.classList.remove("is-reading");
        shown(withIt.querySelector(".reply"));
        typeWords(typingAnswer, function () {
          shown(withIt.querySelector(".diff-outcome"));
        });
      }, 900);
      later(function () {
        shown(without.querySelector(".typing"), false);
        shown(without.querySelector(".reply"));
      }, 1200);
      later(function () {
        shown(without.querySelector(".diff-outcome"));
      }, 1800);
      later(function () {
        if (withIt.querySelector(".diff-outcome.is-shown")) grid.removeAttribute("data-play");
      }, 3200);
    });
  }

  /* ---- see it work: the journey of one rule ------------------------------------------------ */

  // Milliseconds. Steps of 4 s: tell Claude, it lands in the memory, ChatGPT finds it.
  var STEP_START = [0, 4000, 8000];
  var STEP_END = [4000, 8000, 11400];
  var HOLD_END = 11400; // the whole story shows, then the panels fade out...
  var RESET_AT = 11800; // ...go back to their start while hidden...
  var CYCLE = 12000; // ...and fade back in.

  function setupStory(story) {
    var button = document.querySelector("[data-story-toggle]");
    var cues = [];
    each(story.querySelectorAll("[data-on]"), function (el) {
      var off = el.getAttribute("data-off");
      var again = el.getAttribute("data-again");
      cues.push({
        el: el,
        on: Number(el.getAttribute("data-on")),
        off: off === null ? Infinity : Number(off),
        again: again === null ? Infinity : Number(again)
      });
    });
    var steps = story.querySelectorAll("[data-step]");
    var fills = [];
    var drawn = [];
    each(steps, function (step) {
      fills.push(step.querySelector(".story-fill"));
      drawn.push(null);
    });

    var time = 0;
    var last = 0;
    var frame = 0;
    var wasReset = false;
    var shownStep = -1;

    // Draws the story as it is `at` ms into the round (-1: before it starts).
    function render(at) {
      var resetting = at >= RESET_AT;
      var now = resetting ? -1 : at;
      var snap = resetting && !wasReset;
      if (snap) story.classList.add("no-anim");

      each(cues, function (cue) {
        var on = (now >= cue.on && now < cue.off) || now >= cue.again;
        if (cue.el.classList.contains("is-on") !== on) cue.el.classList.toggle("is-on", on);
      });

      var current = now < STEP_END[0] ? 0 : now < STEP_END[1] ? 1 : 2;
      if (current !== shownStep) {
        shownStep = current;
        each(steps, function (step, i) {
          if (i === current) step.setAttribute("aria-current", "step");
          else step.removeAttribute("aria-current");
        });
      }
      each(steps, function (step, i) {
        var share = (now - STEP_START[i]) / (STEP_END[i] - STEP_START[i]);
        share = Math.round(Math.min(1, Math.max(0, share)) * 1000) / 1000;
        if (fills[i] && drawn[i] !== share) {
          fills[i].style.setProperty("--p", String(share));
          drawn[i] = share;
        }
      });

      if (snap) {
        void story.offsetWidth;
        story.classList.remove("no-anim");
      }
      story.classList.toggle("is-fading", at >= HOLD_END && at < RESET_AT);
      wasReset = resetting;
    }

    function tick(stamp) {
      time += Math.min(Math.max(stamp - last, 0), 250); // no big jump after a stalled frame
      last = stamp;
      if (time >= CYCLE) time -= CYCLE;
      render(time);
      frame = window.requestAnimationFrame(tick);
    }

    var loop = makeLoop(story, button, {
      run: function () {
        if (frame) return;
        last = window.performance.now();
        frame = window.requestAnimationFrame(tick);
      },
      stop: function () {
        if (frame) window.cancelAnimationFrame(frame);
        frame = 0;
        // Never rest on the fade between two rounds: show the whole story instead.
        if (time >= HOLD_END) {
          time = STEP_END[2] - 1;
          render(time);
        }
      }
    });

    // A step button shows the end of that step and stops the story there; the arrow keys move
    // between the steps. The page ships them disabled, for visitors without JavaScript.
    function goTo(i) {
      time = STEP_END[i] - 1;
      render(time);
      loop.setWanted(false);
    }

    each(steps, function (step, i) {
      step.disabled = false;
      step.addEventListener("click", function () {
        goTo(i);
      });
      step.addEventListener("keydown", function (event) {
        var to = event.key === "ArrowRight" ? i + 1 : event.key === "ArrowLeft" ? i - 1 : -1;
        if (to < 0 || to >= steps.length) return;
        event.preventDefault();
        steps[to].focus();
        goTo(to);
      });
    });

    function showFinalIfStill() {
      if (!reducedMotion()) return;
      time = STEP_END[2] - 1;
      render(time);
    }

    if (reducedMotion()) showFinalIfStill();
    else render(-1);

    return {
      loop: loop,
      motionChanged: function () {
        showFinalIfStill();
        loop.sync();
      }
    };
  }

  /* ---- every change signed, and undo as in the app ------------------------------------------ */

  function setupInks(panel) {
    var item = panel.querySelector("[data-undo-item]");
    var button = panel.querySelector("[data-undo]");
    var status = document.querySelector("[data-inks-status]");
    var body = item.querySelector(".today-body");
    var row = item.querySelector(".today-row");
    var inner = item.querySelector(".today-body-inner");
    var confirmTimer = 0;
    var backTimer = 0;

    // Claude's layer keeps the height it has with its change open, so opening and closing it (and
    // undoing it) never moves the page.
    onWidth(panel, function () {
      var around = window.getComputedStyle(item);
      item.style.minHeight =
        parseFloat(around.paddingTop) + parseFloat(around.paddingBottom) + row.offsetHeight + inner.scrollHeight + "px";
    });

    function setOpen(open) {
      body.inert = !open;
    }

    // Undo asks once more, like the app; then the change closes and says "Undone". It is a
    // try-out: nothing changes, and after 3 s it is back as it was.
    button.addEventListener("click", function () {
      if (!button.hasAttribute("data-confirm")) {
        button.setAttribute("data-confirm", "");
        confirmTimer = later(function () {
          button.removeAttribute("data-confirm");
        }, 4000);
        return;
      }
      window.clearTimeout(confirmTimer);
      button.removeAttribute("data-confirm");
      item.classList.add("is-undone");
      setOpen(false);
      row.setAttribute("tabindex", "-1");
      row.focus();
      status.textContent = t("inks.undoneNote");
      window.clearTimeout(backTimer);
      backTimer = later(function () {
        item.classList.remove("is-undone");
        setOpen(true);
        status.textContent = "";
      }, 3000);
    });

    // The three changes come in, then Claude's opens on its comparison.
    if (reducedMotion() || !canObserve) return;
    panel.setAttribute("data-play", "");
    item.classList.remove("today-open");
    setOpen(false);
    whenSeen(panel, 0.4, function () {
      panel.classList.add("is-visible");
      later(function () {
        item.classList.add("today-open");
        setOpen(true);
      }, 600);
      later(function () {
        panel.removeAttribute("data-play");
      }, 1400);
    });
  }

  /* ---- you stay in charge: a proposal approved ------------------------------------------------ */

  function setupProposal(panel) {
    var card = panel.querySelector(".proposal-card-inner");
    var result = panel.querySelector(".proposal-result-inner");
    var approve = panel.querySelector('[data-decide="approved"]');
    var timer = 0;
    var pressed = null;

    function set(state) {
      panel.setAttribute("data-state", state);
      card.inert = state !== "open";
      result.inert = state === "open";
    }

    // Each button shows what it leaves behind; after 3 s the proposal is back.
    function choose(state, from) {
      window.clearTimeout(timer);
      var hadFocus = !!from && document.activeElement === from;
      pressed = from;
      set(state);
      if (hadFocus) {
        result.setAttribute("tabindex", "-1");
        result.focus();
      }
      timer = later(function () {
        var refocus = document.activeElement === result;
        set("open");
        if (refocus && pressed) pressed.focus();
      }, 3000);
    }

    each(panel.querySelectorAll("[data-decide]"), function (button) {
      button.addEventListener("click", function () {
        choose(button.getAttribute("data-decide"), button);
      });
    });

    // A and S, as in the app, while the focus is in the proposal.
    panel.addEventListener("keydown", function (event) {
      if (panel.getAttribute("data-state") !== "open" || event.ctrlKey || event.metaKey || event.altKey) return;
      var key = event.key.toLowerCase();
      if (key !== "a" && key !== "s") return;
      event.preventDefault();
      var button = panel.querySelector('[data-decide="' + (key === "a" ? "approved" : "discarded") + '"]');
      button.focus();
      choose(button.getAttribute("data-decide"), button);
    });

    set("open");
    if (reducedMotion() || !canObserve) return;
    // Once in view: after 1.2 s Approve is pressed, and the proposal becomes a rule.
    whenSeen(panel, 0.4, function () {
      later(function () {
        if (panel.getAttribute("data-state") !== "open") return;
        approve.classList.add("is-pressed");
        later(function () {
          approve.classList.remove("is-pressed");
          choose("approved", null);
        }, 150);
      }, 1200);
    });
  }

  /* ---- the bar and the questions ----------------------------------------------------------- */

  // Part of the sky while the sky is behind it, on the ground otherwise. A page with no sky
  // (install.html) has its bar on the ground from the start.
  function setupBar() {
    var bar = document.querySelector("[data-bar]");
    var skies = document.querySelectorAll("[data-sky]");
    if (!bar || !skies.length) return;
    var behind = [];

    function paint() {
      bar.classList.toggle("is-ground", behind.indexOf(true) < 0);
    }

    if (!canObserve) return;
    each(skies, function (sky, i) {
      behind.push(i === 0);
      // A line just under the bar: whatever meets it is what the bar belongs to.
      var under = bar.offsetHeight;
      var observer = null;
      (function watch() {
        if (observer) observer.disconnect();
        observer = new IntersectionObserver(
          function (entries) {
            behind[i] = entries[entries.length - 1].isIntersecting;
            paint();
          },
          { rootMargin: "-" + under + "px 0px -" + Math.max(0, window.innerHeight - under - 1) + "px 0px" }
        );
        observer.observe(sky);
        window.addEventListener("resize", watch, { once: true });
      })();
    });
  }

  // One answer open at a time.
  function setupQuestions() {
    var list = document.querySelectorAll("[data-faq] details");
    each(list, function (details) {
      details.addEventListener("toggle", function () {
        if (!details.open) return;
        each(list, function (other) {
          if (other !== details && other.open) other.open = false;
        });
      });
    });
  }

  /* ---- wiring ------------------------------------------------------------------------------- */

  // If anything in the motion setup fails, show every part in its final state.
  function showEverything() {
    each(document.querySelectorAll("[data-reveal], [data-inks]"), function (block) {
      block.classList.add("is-visible");
    });
    each(document.querySelectorAll("[data-play]"), function (block) {
      block.removeAttribute("data-play");
    });
    each(document.querySelectorAll("[data-on]:not([data-off])"), function (cue) {
      cue.classList.add("is-on");
    });
  }

  function setupMotion() {
    var parts = [];
    setupReveals();
    var scene = document.querySelector("[data-scene]");
    if (scene) parts.push(setupScene(scene));
    var diff = document.querySelector("[data-diff]");
    if (diff) setupDiff(diff);
    var story = document.querySelector("[data-story]");
    if (story) parts.push(setupStory(story));
    var inks = document.querySelector("[data-inks]");
    if (inks) setupInks(inks);
    var proposal = document.querySelector("[data-proposal]");
    if (proposal) setupProposal(proposal);

    document.addEventListener("visibilitychange", function () {
      each(parts, function (part) {
        part.loop.sync();
      });
    });

    if (motionQuery) {
      var onMotionChange = function () {
        each(parts, function (part) {
          part.motionChanged();
        });
      };
      if (motionQuery.addEventListener) motionQuery.addEventListener("change", onMotionChange);
      else if (motionQuery.addListener) motionQuery.addListener(onMotionChange);
    }
  }

  /*
   * Night falls from the top of the window, day rises from the ground. The new theme is a view
   * transition cut along a wavy edge, the horizon, that crosses the window with the last colours of
   * the sunset on it; then the moon comes up from behind the squirrel and the stars light up
   * (styles.css, .is-nightfall). Everything goes through the Web Animations API and the CSSOM, so
   * the CSP holds. Without view transitions, or with reduced motion, the theme simply changes.
   */
  var NIGHTFALL_MS = 900;
  var sunset = 0;

  function switchTheme(next, apply) {
    if (!document.startViewTransition || reducedMotion() || !earth) {
      apply();
      return;
    }
    var falling = next === "dark";
    var turn = ++sunset;
    var width = window.innerWidth;
    var height = window.innerHeight;
    var horizon = earth.horizon(width);
    var moves = [];

    var transition = document.startViewTransition(function () {
      each(document.querySelectorAll(".horizon"), function (old) {
        old.parentNode.removeChild(old);
      });
      root.classList.add("is-turning");
      apply();
      root.classList.toggle("is-nightfall", falling);
      document.body.appendChild(horizon.el);
    });

    transition.ready
      .then(function () {
        // From just out of the window to just out of it on the other side.
        var above = -horizon.height;
        var below = height + 80; // a phone's address bar included
        var from = falling ? above : below;
        var to = falling ? below : above;
        var options = { duration: NIGHTFALL_MS, easing: "cubic-bezier(.45,.05,.35,1)", fill: "both" };

        function cut(at) {
          var edge = horizon.points.map(function (point) {
            return point[0].toFixed(1) + "px " + (point[1] + at).toFixed(1) + "px";
          });
          var far = (falling ? above * 2 : below * 2) + "px";
          var last = horizon.points[horizon.points.length - 1][0] + "px ";
          return "polygon(" + edge.join(",") + "," + last + far + ",0px " + far + ")";
        }

        root.classList.remove("is-turning");
        // "outline-offset" shows nothing (there is no outline), but it keeps the horizon on the same
        // clock as the page's edge. Alone, a transform runs a frame ahead and uncovers the edge.
        var clock = ["0px", "1px"];
        moves.push(
          root.animate({ clipPath: [cut(from), cut(to)], outlineOffset: clock }, extend(options, "::view-transition-new(root)")),
          root.animate(
            { transform: ["translateY(" + from + "px)", "translateY(" + to + "px)"], outlineOffset: clock },
            extend(options, "::view-transition-group(horizon)")
          )
        );
      })
      .catch(function () {
        // The transition was skipped: the theme is already applied.
      });

    transition.finished.then(done, done);

    function done() {
      root.classList.remove("is-turning");
      each(moves, function (move) {
        move.cancel();
      });
      if (horizon.el.parentNode) horizon.el.parentNode.removeChild(horizon.el);
      later(function () {
        if (turn === sunset) root.classList.remove("is-nightfall");
      }, 1200);
    }
  }

  function extend(options, pseudo) {
    return { duration: options.duration, easing: options.easing, fill: options.fill, pseudoElement: pseudo };
  }

  function init() {
    collect();
    applyLang(lang);
    syncTheme();

    each(document.querySelectorAll("[data-set-lang]"), function (button) {
      button.addEventListener("click", function (event) {
        var next = event.currentTarget.getAttribute("data-set-lang");
        if (next !== "it" && next !== "en") return;
        save(LANG_KEY, next);
        if (next !== lang) applyLang(next);
      });
    });

    each(document.querySelectorAll("[data-theme-toggle]"), function (toggle) {
      toggle.addEventListener("click", function () {
        var next = currentTheme() === "dark" ? "light" : "dark";
        switchTheme(next, function () {
          root.setAttribute("data-theme", next);
          save(THEME_KEY, next);
          syncTheme();
        });
      });
    });

    setupBar();
    setupQuestions();

    if (darkQuery) {
      var onSystemChange = function () {
        if (!chosenTheme()) syncTheme();
      };
      if (darkQuery.addEventListener) darkQuery.addEventListener("change", onSystemChange);
      else if (darkQuery.addListener) darkQuery.addListener(onSystemChange);
    }

    try {
      setupMotion();
    } catch (error) {
      if (window.console) console.error("[one-ai-memory] animations off:", error);
      showEverything();
    }
  }

  function start() {
    try {
      init();
    } finally {
      root.classList.remove("i18n-pending");
      root.classList.add("is-ready");
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
