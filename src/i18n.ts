/**
 * The server's own words: pages it renders (consent, messages), errors the web interface
 * shows, and commit subjects (in the memory's language). Italian and English are here, the
 * other languages in src/messages/. The web interface has its own dictionaries in web/src/i18n/.
 */

import type { Lang } from "./config.ts";
import { de } from "./messages/de.ts";
import { es } from "./messages/es.ts";
import { fr } from "./messages/fr.ts";
import { ja } from "./messages/ja.ts";
import { ko } from "./messages/ko.ts";
import { pt } from "./messages/pt.ts";
import { zh } from "./messages/zh.ts";

const isLang = (code: string | undefined): code is Lang => !!code && code in MESSAGES;

/** The interface sends X-OAM-Lang; pages read the interface's cookie, then the browser's Accept-Language. */
export function pickLang(request: Request): Lang {
  const explicit = request.headers.get("X-OAM-Lang")?.trim().toLowerCase();
  if (isLang(explicit)) return explicit;
  const cookie = /(?:^|;\s*)oam-lang=([a-z]{2})\b/.exec(request.headers.get("Cookie") ?? "")?.[1];
  if (isLang(cookie)) return cookie;
  const accept = (request.headers.get("Accept-Language") ?? "").toLowerCase();
  for (const part of accept.split(",")) {
    const tag = part.trim().slice(0, 2);
    if (isLang(tag)) return tag;
  }
  return "en";
}

const it = {
  // API errors
  notFound: "Non trovato.",
  signIn: "Accedi per continuare.",
  conflict: "La nota è cambiata nel frattempo, forse l'ha aggiornata un assistente. Ricarica e riprova.",
  unexpected: "Errore inatteso del server. Riprova tra poco.",
  crossSite: "Richiesta rifiutata: le modifiche possono partire solo da questa app.",
  badFormat: "Formato della richiesta non valido.",
  badRequest: "Richiesta non valida.",
  badPath: "Percorso non valido: usa lettere, numeri, spazi e . _ - ( ), con le cartelle separate da /.",
  sensitive: "Il testo sembra contenere dati sensibili.",
  proposalChanged: "La proposta è cambiata o è già stata gestita. Ricarica la pagina.",
  noteMissing: "Questa nota non esiste, o è stata eliminata.",
  noteExists: "Esiste già una nota con questo percorso.",
  noteGone: "La nota non esiste più: forse è stata eliminata.",
  ruleInProposals: "Una regola non può finire nel file delle proposte.",
  ruleEmpty: "La regola è vuota.",
  ruleTooLong: "La regola, con Quando e Perché, è di {length} caratteri: il massimo è {max}. Accorciala, o dividila in più regole.",
  ruleGone: "La riga da cambiare o togliere non c'è più nel file. Ricarica la pagina.",
  cannotMove: "context.md e il file delle proposte non si possono spostare: gli assistenti li cercano lì.",
  cannotRevert: "La prima modifica della memoria non si può annullare.",
  importEmpty: "Niente da importare: incolla una memoria per riga.",
  connectAgain: "Questa connessione è stata approvata in sola lettura: per farle scrivere o proporre, collegala di nuovo.",
  changedSince: "Un file di questa modifica è cambiato dopo: annullala a mano, o ripristina una versione dalla cronologia della nota.",
  connectionGone: "Questa connessione non esiste più.",
  connectionNameEmpty: "Scrivi un nome per la connessione.",
  tooManyTokens: "Hai già {max} token: revocane uno per crearne un altro.",
  notReady: "La memoria non è ancora pronta: completa l'installazione.",
  githubRefused:
    "GitHub non dà più accesso alla memoria: l'app GitHub potrebbe essere stata sospesa, disinstallata o eliminata. Controlla su github.com/settings/installations.",
  settingsInvalid: "Impostazioni non valide.",
  settingsTooMany: "Al massimo {max} percorsi protetti.",
  settingsBadPath: "Percorso non valido: «{path}». Usa per esempio context.md oppure regole/.",
  settingsNoteSize: "Il limite per nota va da {min} a {max} KB.",
  // updates
  updateNotLinked: "Per aggiornare con un clic, aggiungi all'app GitHub la tua copia del progetto.",
  updateUnknown: "La versione {version} non è tra quelle pubblicate.",
  updateCheckFailed: "Non riesco a leggere l'elenco delle versioni. Riprova tra poco.",
  updateManual: "La versione {version} richiede alcuni passaggi a mano: segui le istruzioni nelle sue note.",
  updateBundle:
    "Il pacchetto dell'aggiornamento non è stato scaricato o non ha superato i controlli: non è cambiato nulla. Riprova più tardi.",
  updateRefused:
    "GitHub ha rifiutato di aggiornare la tua copia del progetto ({repo}): controlla che l'app GitHub vi abbia ancora accesso e che il ramo principale non sia protetto.",
  updateProtected:
    "Nella tua copia del progetto ({repo}) il ramo {branch} è protetto: GitHub accetta modifiche solo tramite pull request. Togli la regola nelle impostazioni del repository su GitHub (Branches o Rules), poi riprova.",
  updateBranchGone:
    "Il ramo {branch} non esiste più nella tua copia del progetto ({repo}). Premi di nuovo Aggiorna: il prossimo tentativo usa il ramo principale attuale della copia.",
  updateMoved: "La tua copia del progetto è cambiata due volte durante l'aggiornamento. Riprova tra poco.",
  updateTimeout: "GitHub ci ha messo troppo a rispondere e l'aggiornamento si è fermato. Riprova tra poco.",
  updateWrangler:
    "Il wrangler.jsonc della tua copia non si può unire alla nuova versione senza cambiare il nome del Worker: non è cambiato nulla. Aggiorna a mano, come spiega «Update by hand» nel README del progetto.",
  updateTooLarge:
    "Questa versione cambia troppi file non di testo ({count}) per installarla con un clic. Vedi «Update by hand» nel README del progetto.",
  updateTreeTooBig:
    "La tua copia del progetto ha troppi file per installare questo aggiornamento con un clic. Vedi «Update by hand» nel README del progetto.",
  // commit subjects
  create: "Crea",
  update: "Aggiorna",
  delete: "Elimina",
  newRule: "Nuova regola",
  ruleChanged: "Regola cambiata",
  taskDone: "Fatto",
  taskReopened: "Da rifare",
  move: "Sposta",
  undo: "Annulla",
  imported: "Importate come proposte",
  restore: "Ripristina",
  ruleRemoved: "Regola tolta",
  proposalApproved: "Proposta approvata",
  proposalDiscarded: "Proposta scartata",
  setupSeed: "Prepara la memoria",
  setupProfile: "Presentazione dall'installazione",
  // pages
  signInFailed: "Accesso con GitHub non riuscito",
  invalidRequest: "Richiesta non valida",
  retryConnector: "Riprova a collegare il connettore dall'app.",
  appUnverifiable: "App non verificabile",
  appUnverifiableText: "Non è stato possibile leggere i dati dell'app che chiede l'accesso.",
  notSetUp: "Installazione da completare",
  notSetUpText: "Apri questo indirizzo nel browser e completa l'installazione, poi collega di nuovo l'assistente.",
  consentTitle: "Collegare «{name}» alla tua memoria condivisa?",
  consentPublisher: "Pubblicata da <strong>{domain}</strong>.",
  consentUnverified: "Questa app si è registrata da sola: il suo nome non è verificato.",
  consentDestination: "L'accesso verrà inviato a <strong>{host}</strong>.",
  consentLoopback: "<strong>L'accesso andrà a un programma sul tuo computer.</strong> Continua solo se hai appena avviato tu il collegamento da quel programma.",
  consentLabel: "Nome di questa connessione",
  consentLabelHint: "Comparirà nella cronologia di ogni modifica, per esempio «Claude lavoro», «Claude personale», «ChatGPT».",
  consentPermissions: "Permessi",
  consentRead: "Leggere la memoria",
  consentWrite: "Aggiungere e modificare la memoria",
  consentAfter: "Dopo aver consentito accederai con GitHub: solo l'account autorizzato può completare il collegamento.",
  consentApprove: "Consenti e accedi con GitHub",
  consentDeny: "Rifiuta",
};

export type Messages = typeof it;

export type ServerMessages = Messages;

const en: Messages = {
  notFound: "Not found.",
  signIn: "Sign in to continue.",
  conflict: "The note changed in the meantime, maybe an assistant updated it. Reload and try again.",
  unexpected: "Unexpected server error. Try again shortly.",
  crossSite: "Request refused: changes can only come from this app.",
  badFormat: "Invalid request format.",
  badRequest: "Invalid request.",
  badPath: "Invalid path: use letters, digits, spaces and . _ - ( ), with folders separated by /.",
  sensitive: "The text seems to contain sensitive data.",
  proposalChanged: "The proposal changed or was already handled. Reload the page.",
  noteMissing: "This note does not exist, or was deleted.",
  noteExists: "A note with this path already exists.",
  noteGone: "The note no longer exists: maybe it was deleted.",
  ruleInProposals: "A rule cannot go into the proposals file.",
  ruleEmpty: "The rule is empty.",
  ruleTooLong: "The rule, with When and Why, is {length} characters long: the limit is {max}. Shorten it, or split it into several rules.",
  ruleGone: "The line to change or remove is no longer in the file. Reload the page.",
  cannotMove: "context.md and the proposals file cannot be moved: assistants look for them there.",
  cannotRevert: "The first change of the memory cannot be undone.",
  importEmpty: "Nothing to import: paste one memory per line.",
  connectAgain: "This connection was approved as read-only: to let it write or propose, connect it again.",
  changedSince: "A file of this change changed afterwards: undo it by hand, or restore a version from the note's history.",
  connectionGone: "This connection no longer exists.",
  connectionNameEmpty: "Type a name for the connection.",
  tooManyTokens: "You already have {max} tokens: revoke one to create another.",
  notReady: "The memory is not ready yet: finish the setup.",
  githubRefused:
    "GitHub no longer gives access to the memory: the GitHub App may have been suspended, uninstalled or deleted. Check github.com/settings/installations.",
  settingsInvalid: "Invalid settings.",
  settingsTooMany: "At most {max} protected paths.",
  settingsBadPath: "Invalid path: “{path}”. Use for example context.md or rules/.",
  settingsNoteSize: "The limit per note goes from {min} to {max} KB.",
  updateNotLinked: "To update with one click, add your copy of the project to the GitHub App.",
  updateUnknown: "Version {version} is not among the published ones.",
  updateCheckFailed: "I can't read the list of versions. Try again shortly.",
  updateManual: "Version {version} needs a few manual steps: follow the instructions in its notes.",
  updateBundle: "The update package could not be downloaded or did not pass its checks: nothing was changed. Try again later.",
  updateRefused:
    "GitHub refused to update your copy of the project ({repo}): check that the GitHub App still has access to it and that its main branch isn't protected.",
  updateProtected:
    "Your copy of the project ({repo}) protects its branch {branch}: GitHub only accepts changes there through pull requests. Remove that rule in the repository's settings on GitHub (Branches or Rules), then try again.",
  updateBranchGone:
    "The branch {branch} no longer exists in your copy of the project ({repo}). Press Update again: the next try uses the copy's current main branch.",
  updateMoved: "Your copy of the project changed twice during the update. Try again shortly.",
  updateTimeout: "GitHub took too long to answer, so the update stopped. Try again shortly.",
  updateWrangler:
    "Your copy's wrangler.jsonc can't be merged with the new version without changing the Worker's name: nothing was changed. Update by hand, as “Update by hand” in the project's README explains.",
  updateTooLarge: "This version changes too many files that aren't text ({count}) to install it with one click. See “Update by hand” in the project's README.",
  updateTreeTooBig: "Your copy of the project has too many files to install this update with one click. See “Update by hand” in the project's README.",
  create: "Create",
  update: "Update",
  delete: "Delete",
  newRule: "New rule",
  ruleChanged: "Rule changed",
  taskDone: "Done",
  taskReopened: "Reopened",
  move: "Move",
  undo: "Undo",
  imported: "Imported as proposals",
  restore: "Restore",
  ruleRemoved: "Rule removed",
  proposalApproved: "Proposal approved",
  proposalDiscarded: "Proposal discarded",
  setupSeed: "Set up the memory",
  setupProfile: "Introduction from the setup",
  signInFailed: "Sign-in with GitHub failed",
  invalidRequest: "Invalid request",
  retryConnector: "Try connecting again from the app.",
  appUnverifiable: "App could not be verified",
  appUnverifiableText: "The details of the app asking for access could not be read.",
  notSetUp: "Setup not finished",
  notSetUpText: "Open this address in a browser and finish the setup, then connect the assistant again.",
  consentTitle: "Connect “{name}” to your shared memory?",
  consentPublisher: "Published by <strong>{domain}</strong>.",
  consentUnverified: "This app registered itself: its name is not verified.",
  consentDestination: "Access will be sent to <strong>{host}</strong>.",
  consentLoopback: "<strong>Access will go to a program on your computer.</strong> Continue only if you just started the connection from that program.",
  consentLabel: "Name of this connection",
  consentLabelHint: "It will appear in the history of every change, for example “Claude work”, “Claude personal”, “ChatGPT”.",
  consentPermissions: "Permissions",
  consentRead: "Read the memory",
  consentWrite: "Add to and change the memory",
  consentAfter: "After you allow it you will sign in with GitHub: only the authorized account can finish the connection.",
  consentApprove: "Allow and sign in with GitHub",
  consentDeny: "Deny",
};

export const MESSAGES: Record<Lang, Messages> = { it, en, de, es, fr, ja, ko, pt, zh };

export type MessageKey = keyof Messages;

/** An error whose message, in the person's language, is meant for them. */
export class HttpError extends Error {
  readonly status: number;
  readonly key: MessageKey;
  readonly extra: Record<string, unknown>;
  constructor(status: number, key: MessageKey, extra: Record<string, unknown> = {}) {
    super(key);
    this.status = status;
    this.key = key;
    this.extra = extra;
  }
}

/** A message, with {placeholders} filled in. Placeholder values are inserted as given: escape HTML before. */
export function t(lang: Lang, key: MessageKey, values: Record<string, string> = {}): string {
  const text = MESSAGES[lang][key] ?? en[key];
  return text.replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? "");
}
