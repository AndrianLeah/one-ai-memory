/*
 * One AI Memory, the landing page: language (Italian or English) and theme (light or dark).
 * Loaded in <head> on purpose: it sets the theme and the language before the first paint.
 * The Italian text lives in index.html, so the page reads fine without JavaScript; the
 * English text is below. Nothing leaves the browser: the two choices stay in localStorage.
 */
(function () {
  "use strict";

  var root = document.documentElement;
  var LANG_KEY = "one-ai-memory-landing:lang";
  var THEME_KEY = "one-ai-memory-landing:theme";
  var CANVAS = { light: "#f1ede4", dark: "#111114" };

  var EN = {
    "meta.title": "One AI Memory · One memory for all your AI assistants",
    "meta.description":
      "One memory for Claude, ChatGPT, Codex, Cursor, Gemini and your other AI assistants: Markdown notes in your private GitHub repository, on a server of your own. Free, open source, installs in three minutes.",
    "skip": "Skip to content",
    "lang.label": "Language",
    "theme.label": "Dark theme",

    "hero.promise": "One memory for all your AI assistants.",
    "hero.lede":
      "Claude, ChatGPT, Codex, Cursor and the others read and write the same notes: what one of them stores, the others can find again. The notes are yours, in a private GitHub repository.",
    "cta.button": "Install in 3 minutes",
    "cta.newTab": "(opens Cloudflare in a new tab)",
    "cta.note":
      'Free: all you need is a <a href="https://github.com/signup" target="_blank" rel="noopener">GitHub</a> account and a <a href="https://dash.cloudflare.com/sign-up" target="_blank" rel="noopener">Cloudflare</a> one.',
    "cta.code": "See the code on GitHub",

    "glance.claudeWork": "Claude work",
    "glance.claudeHome": "Claude personal",
    "glance.repo": "your-name/ai-memory",
    "glance.private": "private",
    "glance.protected": "protected",
    "glance.f2": "projects/website.md",
    "glance.f3": "lessons.md",
    "glance.f4": "proposals.md",
    "glance.via": "via: Claude work · Claude",
    "glance.when": "2 min ago",

    "how.title": "How it works",
    "how.lede": "Three steps. Nothing to install on your computer, no tokens or keys to copy.",
    "art1.value": "jane-doe",
    "art1.hint": "Your GitHub username",
    "how.s1.title": "Press the button",
    "how.s1.text":
      "Cloudflare opens: it copies the project into your GitHub and creates your server. It asks for one thing only, your GitHub username: only that account will be able to sign in.",
    "art2.url": "one-ai-memory.your-name.workers.dev",
    "art2.s1": "Connect GitHub",
    "art2.s2": "Create the memory",
    "art2.private": "private",
    "art2.s3": "Introduce yourself",
    "art2.s4": "Connect your assistants",
    "how.s2.title": "Open your address",
    "how.s2.text":
      "When it's done, Cloudflare shows you an address ending in .workers.dev. Open it: the guided installer has you create your app and the private memory repository on GitHub, in a few clicks. Then it asks your name and which rules every assistant should follow.",
    "art3.add": "Add",
    "art3.install": "Install",
    "art3.connected": "Connected",
    "how.s3.title": "Connect your assistants",
    "how.s3.text":
      "Claude takes one click, once per account. The others get an install button, a ready-made command to copy or a few guided steps. The first time, you name the connection and choose whether the assistant may also write.",
    "how.resume": "Stopped halfway? Open your address again and pick up where you left off.",

    "ai.title": "Which assistants it works with",
    "ai.lede": "These, and any other app that connects to remote MCP servers with OAuth. They all get the same rules, in the same way.",
    "ai.claude": "web, desktop and phone",
    "ai.other": "Zed, Warp, Raycast, Devin…",
    "ai.note":
      "More than one Claude account? Each one gets its own connection, with its own name. ChatGPT offers the full connection on the Business, Enterprise and Edu plans.",

    "trust.title": "Why you can trust it",
    "trust.lede": "The memory is yours in every sense: where it lives, who reads it, what goes into it.",
    "trust.repo.title": "Private, in your GitHub",
    "trust.repo.text":
      "The notes are Markdown files in a private repository in your account: read them, edit them, open them in Obsidian. A public repository is refused.",
    "trust.commit.title": "Every change is a commit",
    "trust.commit.text":
      "Each one says where it came from, for example “via: Claude work · Claude”. Nothing gets lost: the history keeps every version.",
    "trust.server.title": "The server runs on your Cloudflare",
    "trust.server.text":
      "It runs on your account, nobody else's. The project has no server of its own for your notes to pass through, and there's no subscription.",
    "trust.owner.title": "Only you get in",
    "trust.owner.text":
      "Only your GitHub account can open the memory and connect an assistant. Every connection needs your consent, and you can revoke it in one click.",
    "trust.sensitive.title": "No sensitive data",
    "trust.sensitive.text":
      "Passwords, API keys, tokens, card numbers, IBANs and Italian tax codes are blocked before they reach the memory. If you want to save one anyway, you have the last word.",
    "trust.open.title": "Open source",
    "trust.open.text":
      'The code is public: you can read what it does, check it and improve it, <a href="https://github.com/AndrianLeah/one-ai-memory">on GitHub</a>.',

    "faq.title": "Common questions",
    "faq.cost.q": "How much does it cost?",
    "faq.cost.a":
      "Nothing. One AI Memory is free and open source, and for personal use the free plans of GitHub and Cloudflare are enough.",
    "faq.data.q": "Where does my data go?",
    "faq.data.a":
      "Your notes live in your private GitHub repository. Your Cloudflare account holds a cached copy and the connections, with the tokens encrypted. There's no other server in between: the notes only reach the assistants you connect, when they read them.",
    "faq.accounts.q": "I have two Claude accounts: does that work?",
    "faq.accounts.a":
      "Yes. You connect each account once, with its own name, for example “Claude work” and “Claude personal”. They share the same memory, and every change says which account it came from.",
    "faq.write.q": "Can I write notes myself?",
    "faq.write.a":
      "Of course. From the web interface, on your phone too, or directly on GitHub, in Obsidian or in any editor: they're plain Markdown files. Only you can change the rules that apply to everyone: the assistants can propose them, and you approve or reject each one.",
    "faq.skills.q": "Do I need to know how to code?",
    "faq.skills.a":
      "No. Press the button, type your GitHub username and follow the guided installer. To connect the assistants that live in the terminal, like Codex or Claude Code, you paste a ready-made command.",
    "faq.uninstall.q": "How do I uninstall it?",
    "faq.uninstall.a":
      "On GitHub, under Settings → Applications → Installed GitHub Apps, uninstall the memory's app: from then on no assistant can read or write it. Then delete the Worker from the Cloudflare dashboard and, if you like, the app itself under Settings → Developer settings → GitHub Apps. The repository with your notes stays yours: keep it or delete it, like the copy of the project Cloudflare created in your GitHub.",
    "faq.terminal.q": "I'd rather install it from the terminal",
    "faq.terminal.a":
      'Clone the repository and, with Node 22.18 or newer, run <code>npm install</code> and then <code>npm run setup</code>. The <a href="https://github.com/AndrianLeah/one-ai-memory#readme">README</a> also explains the manual installation.',

    "end.title": "Three minutes is all it takes",
    "end.motto": "Like a squirrel, it tucks away what matters and finds it again when you need it.",
    "footer.code": "The code on GitHub",
    "footer.note": "Made with care. No tracking."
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
    // Neither Italian nor English among the browser's languages: English is the likelier to be read.
    return "en";
  }

  var lang = preferredLang();
  root.setAttribute("lang", lang);
  root.classList.add("js");
  if (lang !== "it") root.classList.add("i18n-pending");

  // The Italian of every translatable element, read from the page once.
  var italian = [];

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
      italian.push(entry);
    }
  }

  function translated(key, fallback, next) {
    if (next === "it") return fallback;
    if (Object.prototype.hasOwnProperty.call(EN, key)) return EN[key];
    if (window.console) console.warn("[one-ai-memory] missing English text: " + key);
    return fallback;
  }

  function applyLang(next) {
    lang = next;
    root.setAttribute("lang", next);
    for (var i = 0; i < italian.length; i++) {
      var entry = italian[i];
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
