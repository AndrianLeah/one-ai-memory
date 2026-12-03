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

Manual: Coming from 0.1.0, update by hand once: 0.1.0 has no Update button. Follow “Coming from 0.1.0” in the README, https://github.com/AndrianLeah/one-ai-memory#coming-from-010. From then on, new versions install from Settings → Version. | Se hai la 0.1.0, aggiorna a mano una volta: la 0.1.0 non ha il pulsante Aggiorna. Segui «Coming from 0.1.0» nel README, https://github.com/AndrianLeah/one-ai-memory#coming-from-010. Da lì in poi le nuove versioni si installano da Impostazioni → Versione.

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
