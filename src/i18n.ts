/**
 * The server's own words, in Italian and English: pages it renders (consent,
 * messages), errors the web interface shows, and commit subjects. The web
 * interface has its own dictionaries in web/src/i18n/.
 */

import type { Lang } from "./config.ts";

export const LANGS: readonly Lang[] = ["it", "en"];

/** The interface sends X-OAM-Lang; pages fall back to the browser's Accept-Language. */
export function pickLang(request: Request): Lang {
  const explicit = request.headers.get("X-OAM-Lang")?.trim().toLowerCase();
  if (explicit === "it" || explicit === "en") return explicit;
  const cookie = /(?:^|;\s*)oam-lang=(it|en)\b/.exec(request.headers.get("Cookie") ?? "")?.[1];
  if (cookie === "it" || cookie === "en") return cookie;
  const accept = (request.headers.get("Accept-Language") ?? "").toLowerCase();
  for (const part of accept.split(",")) {
    const tag = part.trim().slice(0, 2);
    if (tag === "it" || tag === "en") return tag;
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
  connectionGone: "Questa connessione non esiste più.",
  notReady: "La memoria non è ancora pronta: completa l'installazione.",
  githubRefused:
    "GitHub non dà più accesso alla memoria: l'app GitHub potrebbe essere stata sospesa, disinstallata o eliminata. Controlla su github.com/settings/installations.",
  settingsInvalid: "Impostazioni non valide.",
  settingsTooMany: "Al massimo {max} percorsi protetti.",
  settingsBadPath: "Percorso non valido: «{path}». Usa per esempio context.md oppure regole/.",
  // commit subjects
  create: "Crea",
  update: "Aggiorna",
  delete: "Elimina",
  newRule: "Nuova regola",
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

type Messages = typeof it;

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
  connectionGone: "This connection no longer exists.",
  notReady: "The memory is not ready yet: finish the setup.",
  githubRefused:
    "GitHub no longer gives access to the memory: the GitHub App may have been suspended, uninstalled or deleted. Check github.com/settings/installations.",
  settingsInvalid: "Invalid settings.",
  settingsTooMany: "At most {max} protected paths.",
  settingsBadPath: "Invalid path: “{path}”. Use for example context.md or rules/.",
  create: "Create",
  update: "Update",
  delete: "Delete",
  newRule: "New rule",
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

const MESSAGES: Record<Lang, Messages> = { it, en };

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
  return MESSAGES[lang][key].replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? "");
}
