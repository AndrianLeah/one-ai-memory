/*
 * One AI Memory, the landing page: language (English or Italian), theme (light or dark) and
 * the page's small animations.
 * Loaded in <head> on purpose: it sets the theme and the language before the first paint.
 * The English text lives in index.html, so the page reads fine without JavaScript; the
 * Italian text is below, next to the English of the few texts this script writes itself.
 * Nothing leaves the browser: the two choices stay in localStorage.
 */
(function () {
  "use strict";

  var root = document.documentElement;
  var LANG_KEY = "one-ai-memory-landing:lang";
  var THEME_KEY = "one-ai-memory-landing:theme";
  var CANVAS = { light: "#f1ede4", dark: "#111114" };

  var IT = {
    "meta.title": "One AI Memory · Una sola memoria per tutti i tuoi assistenti AI",
    "meta.description":
      "Una sola memoria per Claude, ChatGPT, Codex, Cursor, Gemini e gli altri assistenti AI: note che restano tue, nel tuo GitHub privato, su un server tuo. Gratis, open source, si installa in tre minuti.",
    "skip": "Vai al contenuto",
    "lang.label": "Lingua",
    "theme.label": "Tema scuro",

    "hero.title": "Dillo a un'AI.<br>Lo sanno tutte.",
    "hero.lede":
      "Claude, ChatGPT, Codex, Cursor e gli altri condividono una sola memoria: le tue preferenze, le tue regole, a che punto è ogni progetto. Apri una nuova chat in qualsiasi app: sa già tutto.",
    "hero.free": "Gratis",
    "hero.private": "Privata, nel tuo GitHub",
    "hero.open": "Open source",
    "cta.button": "Installa in 3 minuti",
    "cta.newTab": "(si apre Cloudflare in una nuova scheda)",
    "cta.note":
      'Servono solo un account <a href="https://github.com/signup" target="_blank" rel="noopener">GitHub</a> e uno <a href="https://dash.cloudflare.com/sign-up" target="_blank" rel="noopener">Cloudflare</a>.',
    "cta.code": "Guarda il codice su GitHub",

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
    "ig.s1.title": "Collega GitHub",
    "ig.s1.text": "Sotto <strong>Git account</strong> premi <strong>New GitHub connection</strong> e autorizza Cloudflare su GitHub. Solo la prima volta: poi il tuo account è già lì.",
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
    "cta.star": "Metti una stella su GitHub",

    "live.alt":
      "Illustrazione: Claude, ChatGPT, Codex, Cursor e Claude Code scrivono tutti nella stessa memoria privata, e ogni modifica viene salvata lì con chi l'ha fatta.",
    "live.saving": " · scrive…",
    "live.repo": "tuo-nome/memoria-ai",
    "live.private": "privato",
    "live.recent": "Modifiche recenti",
    "live.newest": "dalla più recente",
    "live.foot": "Ogni modifica viene salvata con chi l'ha fatta, e la puoi leggere su GitHub.",
    "writer.claudeWork": "Claude lavoro",

    "diff.eyebrow": "La differenza",
    "diff.title": "Basta ricominciare da zero",
    "diff.lede": "La stessa richiesta in una nuova chat, una settimana dopo.",
    "diff.without": "Senza One AI Memory",
    "diff.with": "Con One AI Memory",
    "diff.ctx": "nuova chat, una settimana dopo",
    "diff.user": "Riprendiamo il sito web.",
    "diff.without.answer": "Certo! Prima raccontami: che framework usa, dov'è ospitato e cosa resta da fare?",
    "diff.read": "Ha letto la tua memoria",
    "diff.with.answer":
      "Riprendo da martedì su Claude: ora tocca al modulo di contatto. Come dicono le tue regole, uso pnpm e faccio il deploy solo dal branch main.",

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

    "see.eyebrow": "In pratica",
    "see.title": "Vedilo all'opera",
    "see.lede":
      "Ecco il viaggio di una regola: da Claude, nella tua memoria, fino a ChatGPT in una chat successiva.",
    "see.tag": "Esempio illustrativo",
    "see.you": "Tu:",
    "see.c.ctx": "account di lavoro",
    "see.c.user": "Da ora in poi in questo progetto usiamo pnpm.",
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
    "see.g.composer": "Scrivi a ChatGPT…",
    "see.steps": "I passi dell'esempio",
    "see.s1": "Lo dici a Claude una volta",
    "see.s2": "Viene salvato nella tua memoria",
    "see.s3": "ChatGPT lo ritrova più tardi",

    "how.eyebrow": "Installazione",
    "how.title": "Come funziona",
    "how.lede": "Tre passi. Niente da installare sul computer, nessun token o chiave da copiare.",
    "art1.value": "mario-rossi",
    "art1.hint": "Il tuo nome utente GitHub",
    "how.s1.title": "Premi il pulsante",
    "how.s1.text":
      "Si apre Cloudflare: copia il progetto nel tuo GitHub e crea il tuo server. Ti chiede una cosa sola, il tuo nome utente GitHub: solo quell'account potrà entrare.",
    "art2.url": "one-ai-memory.tuo-nome.workers.dev",
    "art2.s1": "Collega GitHub",
    "art2.s2": "Crea la memoria",
    "art2.private": "privata",
    "art2.s3": "Presentati",
    "art2.s4": "Collega gli assistenti",
    "how.s2.title": "Apri il tuo indirizzo",
    "how.s2.text":
      "Alla fine Cloudflare ti mostra un indirizzo che finisce con .workers.dev. Aprilo: l'installazione guidata ti fa creare su GitHub, in pochi clic, la tua app e il repository privato della memoria. Poi ti chiede come ti chiami e quali regole valgono per tutti gli assistenti.",
    "art3.term": "Terminale",
    "art3.connected": "Collegato",
    "how.s3.title": "Collega gli assistenti",
    "how.s3.text":
      "Claude con un clic, una volta per account. Per gli altri c'è un pulsante di installazione, un comando pronto da copiare o qualche passo guidato. La prima volta dai un nome al collegamento e scegli se l'assistente può anche scrivere.",
    "how.resume": "Ti fermi a metà? Riapri il tuo indirizzo e riparti da dove eri.",

    "ai.eyebrow": "Compatibilità",
    "ai.title": "Con quali assistenti funziona",
    "ai.lede": "Con questi, e con ogni altra app che si collega ai server MCP sul web. Tutti ricevono le stesse regole, nello stesso modo.",
    "ai.claude": "web, desktop e telefono",
    "ai.other": "Zed, Warp, Raycast, Devin…",
    "ai.note":
      "Più account Claude? Ognuno ha il suo collegamento, con il suo nome. Con ChatGPT il collegamento completo c'è sui piani Business, Enterprise ed Edu.",

    "trust.eyebrow": "Privacy",
    "trust.title": "Perché fidarsi",
    "trust.lede": "La memoria è tua in ogni senso: dove sta, chi la legge, cosa ci finisce dentro.",
    "trust.repo.title": "Nel tuo GitHub, privata",
    "trust.repo.text":
      "Le note sono semplici file di testo in un repository privato del tuo GitHub: le leggi, le modifichi, le apri in Obsidian. Un repository pubblico viene rifiutato.",
    "trust.commit.title": "Ogni modifica resta",
    "trust.commit.text":
      "Ognuna dice da dove arriva, per esempio «via: Claude lavoro · Claude». Non si perde niente: la cronologia conserva ogni versione, e puoi annullare qualsiasi modifica.",
    "trust.server.title": "Il server è sul tuo Cloudflare",
    "trust.server.text":
      "Gira sul tuo account, non su quello di qualcun altro. Il progetto non ha un server suo da cui passano le tue note, e non c'è nessun abbonamento.",
    "trust.owner.title": "Entri solo tu",
    "trust.owner.text":
      "Solo il tuo account GitHub può aprire la memoria e collegare un assistente. Ogni collegamento chiede il tuo consenso, e lo revochi con un clic.",
    "trust.sensitive.title": "Niente dati sensibili",
    "trust.sensitive.text":
      "Password, chiavi API, token, numeri di carta, IBAN e codici fiscali vengono bloccati prima di finire in memoria. Se vuoi salvarne uno lo stesso, l'ultima parola è tua.",
    "trust.open.title": "Open source",
    "trust.open.text":
      'Il codice è pubblico, con licenza MIT: puoi leggere cosa fa, verificarlo e migliorarlo, <a href="https://github.com/AndrianLeah/one-ai-memory">su GitHub</a>.',

    "faq.eyebrow": "Domande",
    "faq.title": "Domande frequenti",
    "faq.readme":
      'Il <a href="https://github.com/AndrianLeah/one-ai-memory#readme">README</a> su GitHub spiega il resto. Per come funziona dentro, compresa l\'installazione manuale, vedi i <a href="https://github.com/AndrianLeah/one-ai-memory/blob/main/TECHNICAL.md">dettagli tecnici</a>.',
    "faq.why.q": "In cosa è diverso dalla memoria di ChatGPT o di Claude?",
    "faq.why.a":
      "La memoria di ogni app resta dentro quell'app: quello che ricorda ChatGPT, Claude non lo sa, e un assistente nel tuo editor di codice parte da zero. Qui tutti gli assistenti condividono la stessa memoria, ed è tua: puoi leggere e correggere ogni nota, approvi tu le regole e decidi cosa può cambiare ogni assistente.",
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

    "end.title": "Bastano tre minuti",
    "end.motto": "Come uno scoiattolo, mette da parte ciò che conta e lo ritrova quando serve.",
    "end.star": "Se ti è utile, una stella su GitHub aiuta altre persone a trovarlo.",
    "footer.by": "Creato da Andrian Leah",
    "footer.license": "Licenza MIT",
    "footer.note": "Nessun tracciamento.",

    // The two Pause buttons keep one name: aria-pressed="true" says the animation is paused.
    "loop.feed": "Metti in pausa l'animazione della memoria",
    "loop.story": "Metti in pausa l'esempio",
    "loop.short": "Pausa",

    // Written by this script (see EN below).
    "feed.age0": "adesso",
    "feed.age1": "4 minuti fa",
    "feed.age2": "18 minuti fa",
    "feed.age3": "1 ora fa",
    "feed.age4": "ieri",
    "feed.gradle": "Aggiunge una lezione su Gradle",
    "feed.status": "Aggiorna lo stato del progetto",
    "feed.ci": "Annota perché il test CI fallisce",
    "feed.api": "Regola per i nomi delle API",
    "feed.release": "Salva la checklist del rilascio",
    "feed.s1": "Registra una scelta sul database",
    "feed.s2": "Regola per i messaggi di commit",
    "feed.s3": "Annota il nuovo endpoint API",
    "feed.s4": "Riassume la riunione di oggi",
    "feed.s5": "Salva le note sul setup del server",
    "feed.s6": "Aggiunge una lezione su Docker",
    "feed.s7": "Aggiorna i prossimi passi",
    "feed.s8": "Propone una regola per le review"
  };

  // The English of the texts this script writes itself: the hero feed.
  var EN = {
    "writer.claudeWork": "Claude work",
    "writer.chatgpt": "ChatGPT",
    "writer.codex": "Codex",
    "writer.cursor": "Cursor",
    "writer.claudeCode": "Claude Code",
    "feed.age0": "just now",
    "feed.age1": "4 minutes ago",
    "feed.age2": "18 minutes ago",
    "feed.age3": "1 hour ago",
    "feed.age4": "yesterday",
    "feed.gradle": "Adds a lesson about Gradle",
    "feed.status": "Updates the project status",
    "feed.ci": "Notes why the CI test fails",
    "feed.api": "Adds a rule for API names",
    "feed.release": "Saves the release checklist",
    "feed.s1": "Records a database decision",
    "feed.s2": "Adds a rule for commit messages",
    "feed.s3": "Notes the new API endpoint",
    "feed.s4": "Sums up today's meeting",
    "feed.s5": "Saves the server setup notes",
    "feed.s6": "Adds a lesson about Docker",
    "feed.s7": "Updates the next steps",
    "feed.s8": "Proposes a rule for reviews"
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

  function reducedMotion() {
    return !!(motionQuery && motionQuery.matches);
  }

  // True when enough of a block is on screen: a share of it, or of the screen for tall blocks.
  function onScreen(entry, share) {
    if (!entry.isIntersecting) return false;
    return entry.intersectionRatio >= share || entry.intersectionRect.height >= window.innerHeight * 0.5;
  }

  var THRESHOLDS = [0, 0.1, 0.2, 0.25, 0.3, 0.4, 0.5];

  // A4-A7: each [data-reveal] block gets .is-visible once, when enough of it shows.
  function setupReveals() {
    var blocks = document.querySelectorAll("[data-reveal]");
    if (!("IntersectionObserver" in window)) {
      each(blocks, function (block) {
        block.classList.add("is-visible");
      });
      return;
    }
    var observer = new IntersectionObserver(
      function (entries) {
        each(entries, function (entry) {
          var share = parseFloat(entry.target.getAttribute("data-reveal")) || 0.25;
          if (onScreen(entry, share)) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: THRESHOLDS }
    );
    each(blocks, function (block) {
      observer.observe(block);
    });
  }

  /*
   * A loop that runs only while it is on screen, the tab is visible, motion is welcome and
   * the visitor has not pressed Pause. Otherwise its element gets .is-paused, which freezes
   * its CSS animations where they are.
   * The Pause button is a toggle: its name stays "Pause…" and aria-pressed="true" means paused
   * (the icon turns to play).
   */
  function makeLoop(el, button, hooks) {
    var wanted = true;
    var inView = !("IntersectionObserver" in window);

    function running() {
      return wanted && inView && !document.hidden && !reducedMotion();
    }

    function sync() {
      var run = running();
      el.classList.toggle("is-paused", !run);
      if (run) hooks.run();
      else hooks.stop();
    }

    function paint() {
      if (button) button.setAttribute("aria-pressed", String(!wanted));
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
    return { sync: sync, running: running, setWanted: setWanted };
  }

  /* ---- A2: the live memory feed in the hero ------------------------------------------------- */

  // Badge color and initials of each assistant.
  var WRITERS = {
    claudeWork: ["b-claude", "Cl"],
    chatgpt: ["b-chatgpt", "GPT"],
    codex: ["b-codex", "Cx"],
    cursor: ["b-cursor", "Cu"],
    claudeCode: ["b-code", "</>"]
  };
  // Who writes next, in turn, and the eight sample commits they cycle through.
  var TURNS = ["claudeWork", "codex", "cursor", "claudeCode", "chatgpt"];
  var SAMPLES = ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"];
  var VISIBLE_ROWS = 5;
  var FEED_START = 1200;

  function setupFeed(live) {
    var list = live.querySelector(".feed");
    var button = live.querySelector("[data-loop-toggle]");
    var lanes = {};
    each(live.querySelectorAll(".lane"), function (lane) {
      lanes[lane.getAttribute("data-writer")] = lane;
    });

    var turn = 0;
    var busy = false; // a commit is on its way (4.2 s)
    var slid = false; // ...and its row has already slid in
    var started = false;
    var writing = null;

    function span(className, text) {
      var el = document.createElement("span");
      el.className = className;
      if (text) el.textContent = text;
      return el;
    }

    // Texts of the rows, in the current language. Ages go by position: the newest is "just now".
    function paint() {
      var shift = busy && !slid ? 1 : 0;
      each(list.children, function (row, i) {
        var age = Math.max(0, i - shift);
        if (age >= VISIBLE_ROWS) return;
        row.querySelector(".commit-msg").textContent = t("feed." + row.getAttribute("data-msg"));
        row.querySelector(".commit-meta").textContent =
          t("writer." + row.getAttribute("data-writer")) + " · " + t("feed.age" + age);
      });
    }

    // The page's static picture (no motion): the newest row highlighted, its wire lit.
    function showStatic(on) {
      var newest = list.firstElementChild;
      each(list.children, function (row) {
        row.classList.toggle("is-hl", on && row === newest);
      });
      each(live.querySelectorAll(".lane"), function (lane) {
        lane.classList.toggle("is-last", on && !!newest && lane.getAttribute("data-writer") === newest.getAttribute("data-writer"));
      });
    }

    function commit() {
      var writer = TURNS[turn % TURNS.length];
      var msg = SAMPLES[turn % SAMPLES.length];
      turn++;
      busy = true;
      slid = false;

      var row = document.createElement("li");
      row.className = "commit";
      row.setAttribute("data-writer", writer);
      row.setAttribute("data-msg", msg);
      var text = span("commit-text");
      text.appendChild(span("commit-msg"));
      text.appendChild(span("commit-meta"));
      row.appendChild(span("commit-hl"));
      row.appendChild(span("badge " + WRITERS[writer][0], WRITERS[writer][1]));
      row.appendChild(text);

      list.insertBefore(row, list.firstChild);
      var leaving = list.children[VISIBLE_ROWS];
      if (leaving) leaving.classList.add("is-leaving");
      paint();

      // The CSS does the rest: wire, dot, ring, slide, fade (see styles.css, A2).
      writing = lanes[writer];
      row.classList.add("is-entering");
      list.classList.add("is-shifting");
      writing.classList.add("is-writing");
    }

    function finish() {
      while (list.children.length > VISIBLE_ROWS) list.removeChild(list.lastElementChild);
      each(list.querySelectorAll(".is-entering"), function (row) {
        row.classList.remove("is-entering");
      });
      list.classList.remove("is-shifting");
      if (writing) writing.classList.remove("is-writing");
      writing = null;
      busy = false;
      slid = false;
      void list.offsetWidth; // so the same classes start their animations afresh next time
    }

    // The rows slide 1.1 s into the commit: that's when the ages move along.
    list.addEventListener("animationstart", function (event) {
      if (event.target !== list) return;
      slid = true;
      paint();
    });

    // A commit ends when its wire has finished (4.2 s); then the next writer's turn.
    live.addEventListener("animationend", function (event) {
      if (event.animationName !== "wire-lit" || !event.target.classList.contains("wire-on")) return;
      finish();
      if (loop.running()) commit();
    });

    var loop = makeLoop(live, button, {
      run: function () {
        if (started && !busy) commit();
      },
      stop: function () {}
    });

    onLang.push(paint);
    paint();
    showStatic(reducedMotion());

    window.setTimeout(function () {
      started = true;
      loop.sync();
    }, FEED_START);

    return {
      loop: loop,
      motionChanged: function () {
        if (reducedMotion()) finish();
        showStatic(reducedMotion());
        loop.sync();
      }
    };
  }

  /* ---- A3: "See it work", the story of one rule ----------------------------------------------- */

  // Milliseconds. Steps: tell Claude, it lands in the memory, ChatGPT finds it.
  var STEP_START = [0, 2400, 3600];
  var STEP_END = [2400, 3600, 5500];
  var HOLD_END = 9500; // the full story stays on screen 4 s, then the panels fade out...
  var RESET_AT = 9900; // ...go back to their start while hidden...
  var CYCLE = 10300; // ...and fade back in.

  function setupStory(story) {
    var button = document.querySelector("[data-story-toggle]");
    var cues = [];
    each(story.querySelectorAll("[data-on]"), function (el) {
      var off = el.getAttribute("data-off");
      cues.push({ el: el, on: Number(el.getAttribute("data-on")), off: off === null ? Infinity : Number(off) });
    });
    var steps = story.querySelectorAll("[data-step]");
    var fills = [];
    var drawn = [];
    each(steps, function (step, i) {
      fills.push(step.querySelector(".bar-fill"));
      drawn.push(null);
    });

    var time = 0;
    var last = 0;
    var frame = 0;
    var wasReset = false;
    var shownStep = -1; // the step that has aria-current now

    // Draws the story as it is `at` ms into the cycle (-1: before it starts).
    function render(at) {
      var resetting = at >= RESET_AT;
      var now = resetting ? -1 : at;
      var snap = resetting && !wasReset;
      if (snap) story.classList.add("no-anim");

      each(cues, function (cue) {
        var on = now >= cue.on && now < cue.off;
        if (cue.el.classList.contains("is-on") !== on) cue.el.classList.toggle("is-on", on);
      });

      var current = now < STEP_END[0] ? 0 : now < STEP_END[1] ? 1 : 2;
      var stepChanged = current !== shownStep;
      shownStep = current;
      each(steps, function (step, i) {
        if (stepChanged) {
          if (i === current) step.setAttribute("aria-current", "step");
          else step.removeAttribute("aria-current");
        }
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
        // Never rest on the fade between two cycles: show the whole story instead.
        if (time >= HOLD_END) {
          time = STEP_END[2] - 1;
          render(time);
        }
      }
    });

    // A step button shows the end of that step (the last moment that is still that step) and
    // pauses the story there. The page ships them disabled, for visitors without JavaScript.
    each(steps, function (step, i) {
      step.disabled = false;
      step.addEventListener("click", function () {
        time = STEP_END[i] - 1;
        render(time);
        loop.setWanted(false);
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

  /* ---- wiring ------------------------------------------------------------------------------- */

  // If anything in the motion setup fails, show every illustration in its final state.
  function showEverything() {
    each(document.querySelectorAll("[data-reveal]"), function (block) {
      block.classList.add("is-visible");
    });
    each(document.querySelectorAll("[data-on]:not([data-off])"), function (cue) {
      cue.classList.add("is-on");
    });
  }

  function setupMotion() {
    var parts = [];
    setupReveals();
    var live = document.querySelector("[data-live]");
    if (live) parts.push(setupFeed(live));
    var story = document.querySelector("[data-story]");
    if (story) parts.push(setupStory(story));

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
   * The new theme grows out of the button as a circle until it covers the page.
   * A view transition snapshots the old page; the new one is revealed with a
   * clip-path animated through the Web Animations API (no inline styles, so
   * the CSP holds). Without view transitions, or with reduced motion, the
   * theme simply changes.
   */
  function switchTheme(next, from, apply) {
    if (!document.startViewTransition || reducedMotion() || !from || !from.getBoundingClientRect) {
      apply();
      return;
    }
    var box = from.getBoundingClientRect();
    var x = box.left + box.width / 2;
    var y = box.top + box.height / 2;
    var radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    var transition = document.startViewTransition(apply);
    transition.ready
      .then(function () {
        document.documentElement.animate(
          { clipPath: ["circle(0px at " + x + "px " + y + "px)", "circle(" + radius + "px at " + x + "px " + y + "px)"] },
          { duration: 560, easing: "cubic-bezier(.45,0,.25,1)", pseudoElement: "::view-transition-new(root)" }
        );
      })
      .catch(function () {
        // the transition was skipped: the theme is already applied
      });
  }

  /* The top bar's brand appears once the hero's title has slid under the bar. */
  function setupTopbar() {
    var bar = document.querySelector(".topbar");
    var title = document.getElementById("title");
    if (!bar) return;
    if (!title || !("IntersectionObserver" in window)) {
      bar.classList.add("is-past-hero");
      return;
    }
    new IntersectionObserver(
      function (entries) {
        var entry = entries[entries.length - 1];
        bar.classList.toggle("is-past-hero", !entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { rootMargin: "-" + bar.offsetHeight + "px 0px 0px 0px" }
    ).observe(title);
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
      toggle.addEventListener("click", function (event) {
        var next = currentTheme() === "dark" ? "light" : "dark";
        switchTheme(next, event.currentTarget, function () {
          root.setAttribute("data-theme", next);
          save(THEME_KEY, next);
          syncTheme();
        });
      });
    });

    setupTopbar();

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
