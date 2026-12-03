/*
 * One AI Memory, the landing page: language (English or Italian) and theme (light or dark).
 * Loaded in <head> on purpose: it sets the theme and the language before the first paint.
 * The English text lives in index.html, so the page reads fine without JavaScript; the
 * Italian text is below. Nothing leaves the browser: the two choices stay in localStorage.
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
      "Una sola memoria per Claude, ChatGPT, Codex, Cursor, Gemini e gli altri assistenti AI: note Markdown nel tuo repository GitHub privato, su un server tuo. Gratis, open source, si installa in tre minuti.",
    "skip": "Vai al contenuto",
    "lang.label": "Lingua",
    "theme.label": "Tema scuro",

    "hero.promise": "Una sola memoria per tutti i tuoi assistenti AI.",
    "hero.lede":
      "Claude, ChatGPT, Codex, Cursor e gli altri leggono e scrivono le stesse note: quello che uno mette in memoria, gli altri lo ritrovano. Le note sono tue, in un repository GitHub privato.",
    "cta.button": "Installa in 3 minuti",
    "cta.newTab": "(si apre Cloudflare in una nuova scheda)",
    "cta.note":
      'Gratis: servono solo un account <a href="https://github.com/signup" target="_blank" rel="noopener">GitHub</a> e uno <a href="https://dash.cloudflare.com/sign-up" target="_blank" rel="noopener">Cloudflare</a>.',
    "cta.code": "Guarda il codice su GitHub",

    "glance.claudeWork": "Claude lavoro",
    "glance.claudeHome": "Claude personale",
    "glance.repo": "tuo-nome/memoria-ai",
    "glance.private": "privato",
    "glance.protected": "protetto",
    "glance.f2": "progetti/sito-web.md",
    "glance.f3": "lezioni.md",
    "glance.f4": "proposte.md",
    "glance.via": "via: Claude lavoro · Claude",
    "glance.when": "2 min fa",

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
    "art3.add": "Aggiungi",
    "art3.install": "Installa",
    "art3.connected": "Collegato",
    "how.s3.title": "Collega gli assistenti",
    "how.s3.text":
      "Claude con un clic, una volta per account. Per gli altri c'è un pulsante di installazione, un comando pronto da copiare o qualche passo guidato. La prima volta dai un nome al collegamento e scegli se l'assistente può anche scrivere.",
    "how.resume": "Ti fermi a metà? Riapri il tuo indirizzo e riparti da dove eri.",

    "ai.title": "Con quali assistenti",
    "ai.lede": "Con questi, e con ogni altra app che si collega a server MCP remoti con OAuth. Tutti ricevono le stesse regole, nello stesso modo.",
    "ai.claude": "web, desktop e telefono",
    "ai.other": "Zed, Warp, Raycast, Devin…",
    "ai.note":
      "Più account Claude? Ognuno ha il suo collegamento, con il suo nome. Con ChatGPT il collegamento completo c'è sui piani Business, Enterprise ed Edu.",

    "trust.title": "Perché fidarsi",
    "trust.lede": "La memoria è tua in ogni senso: dove sta, chi la legge, cosa ci finisce dentro.",
    "trust.repo.title": "Nel tuo GitHub, privata",
    "trust.repo.text":
      "Le note sono file Markdown in un repository privato del tuo account: le leggi, le modifichi, le apri in Obsidian. Un repository pubblico viene rifiutato.",
    "trust.commit.title": "Ogni modifica è un commit",
    "trust.commit.text":
      "Ogni commit dice da dove arriva, per esempio «via: Claude lavoro · Claude». Non si perde niente: la cronologia conserva ogni versione.",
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
      'Il codice è pubblico: puoi leggere cosa fa, verificarlo e migliorarlo, <a href="https://github.com/AndrianLeah/one-ai-memory">su GitHub</a>.',

    "faq.title": "Domande frequenti",
    "faq.cost.q": "Quanto costa?",
    "faq.cost.a":
      "Niente. One AI Memory è gratuito e open source, e per l'uso personale bastano i piani gratuiti di GitHub e di Cloudflare.",
    "faq.data.q": "Dove finiscono i miei dati?",
    "faq.data.a":
      "Le note stanno nel tuo repository GitHub privato. Sul tuo account Cloudflare ci sono una copia in cache e i collegamenti, con i token cifrati. Non c'è nessun altro server in mezzo: le note arrivano solo agli assistenti che colleghi tu, quando le leggono.",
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
      "Su GitHub, in Settings → Applications → Installed GitHub Apps, disinstalla l'app della memoria: da quel momento nessun assistente può più leggerla o scriverla. Poi elimina il Worker dalla dashboard di Cloudflare e, se vuoi, l'app stessa da Settings → Developer settings → GitHub Apps. Il repository con le tue note resta tuo: tienilo o eliminalo, come la copia del progetto che Cloudflare ha creato nel tuo GitHub.",
    "faq.terminal.q": "Preferisco installarlo dal terminale",
    "faq.terminal.a":
      'Clona il repository e, con Node 22.18 o più recente, esegui <code>npm install</code> e poi <code>npm run setup</code>. Il <a href="https://github.com/AndrianLeah/one-ai-memory#readme">README</a> spiega anche l\'installazione manuale.',

    "end.title": "Bastano tre minuti",
    "end.motto": "Come uno scoiattolo, mette da parte ciò che conta e lo ritrova quando serve.",
    "footer.code": "Il codice su GitHub",
    "footer.note": "Fatto con cura, senza tracciamento."
  };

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
    var toggles = document.querySelectorAll("[data-theme-toggle]");
    for (var i = 0; i < toggles.length; i++) toggles[i].setAttribute("aria-pressed", String(theme === "dark"));
    if (chosenTheme()) {
      var metas = document.querySelectorAll('meta[name="theme-color"]');
      for (var j = 0; j < metas.length; j++) metas[j].setAttribute("content", CANVAS[theme]);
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

  function collect() {
    var nodes = document.querySelectorAll("[data-i18n], [data-i18n-html], [data-i18n-attr]");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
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
        var pairs = el.getAttribute("data-i18n-attr").split(";");
        for (var k = 0; k < pairs.length; k++) {
          var parts = pairs[k].split(":");
          var name = (parts[0] || "").trim();
          var key = (parts[1] || "").trim();
          if (name && key) entry.attrs.push({ name: name, key: key, value: el.getAttribute(name) || "" });
        }
      }
      english.push(entry);
    }
  }

  function translated(key, fallback, next) {
    if (next === "en") return fallback;
    if (Object.prototype.hasOwnProperty.call(IT, key)) return IT[key];
    if (window.console) console.warn("[one-ai-memory] missing Italian text: " + key);
    return fallback;
  }

  function applyLang(next) {
    lang = next;
    root.setAttribute("lang", next);
    for (var i = 0; i < english.length; i++) {
      var entry = english[i];
      if (entry.textKey) entry.el.textContent = translated(entry.textKey, entry.text, next);
      // Only the constant strings above and the page's own markup ever go through innerHTML.
      if (entry.htmlKey) entry.el.innerHTML = translated(entry.htmlKey, entry.html, next);
      for (var k = 0; k < entry.attrs.length; k++) {
        var attr = entry.attrs[k];
        entry.el.setAttribute(attr.name, translated(attr.key, attr.value, next));
      }
    }
    var buttons = document.querySelectorAll("[data-set-lang]");
    for (var b = 0; b < buttons.length; b++) {
      buttons[b].setAttribute("aria-pressed", String(buttons[b].getAttribute("data-set-lang") === next));
    }
  }

  /* ---- wiring ------------------------------------------------------------------------------- */

  function init() {
    collect();
    applyLang(lang);
    syncTheme();

    var buttons = document.querySelectorAll("[data-set-lang]");
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].addEventListener("click", function (event) {
        var next = event.currentTarget.getAttribute("data-set-lang");
        if (next !== "it" && next !== "en") return;
        save(LANG_KEY, next);
        if (next !== lang) applyLang(next);
      });
    }

    var toggles = document.querySelectorAll("[data-theme-toggle]");
    for (var t = 0; t < toggles.length; t++) {
      toggles[t].addEventListener("click", function () {
        var next = currentTheme() === "dark" ? "light" : "dark";
        root.setAttribute("data-theme", next);
        save(THEME_KEY, next);
        syncTheme();
      });
    }

    if (darkQuery) {
      var onSystemChange = function () {
        if (!chosenTheme()) syncTheme();
      };
      if (darkQuery.addEventListener) darkQuery.addEventListener("change", onSystemChange);
      else if (darkQuery.addListener) darkQuery.addListener(onSystemChange);
    }
  }

  function start() {
    try {
      init();
    } finally {
      root.classList.remove("i18n-pending");
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
