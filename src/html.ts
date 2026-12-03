/** The few HTML pages the server shows: home, consent, messages. */

import type { ConsentDescription } from "@cloudflare/workers-oauth-provider";

export const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const STYLE = `
:root{color-scheme:light dark;--bg:#f7f7f5;--card:#fff;--fg:#1d1d1b;--muted:#6b6b66;--line:#e3e3de;--accent:#2f5d50;--warn:#8a4b00}
@media (prefers-color-scheme:dark){:root{--bg:#141413;--card:#1f1f1d;--fg:#ececea;--muted:#a3a39e;--line:#33332f;--accent:#7fb5a3;--warn:#f0b35a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:520px;margin:48px auto;padding:0 16px}.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:24px}
h1{font-size:1.3rem;margin:0 0 12px}p{margin:0 0 12px}.muted{color:var(--muted);font-size:.9rem}.warn{color:var(--warn)}
label{display:block;margin:0 0 10px}input[type=text]{width:100%;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:transparent;color:inherit;font:inherit}
fieldset{border:1px solid var(--line);border-radius:8px;padding:10px 12px;margin:16px 0}legend{padding:0 4px;color:var(--muted);font-size:.9rem}
.row{display:flex;gap:10px;margin-top:20px;flex-wrap:wrap}button{font:inherit;padding:9px 16px;border-radius:8px;border:1px solid var(--line);background:transparent;color:inherit;cursor:pointer}
button.primary{background:var(--accent);border-color:var(--accent);color:var(--card)}code{font-size:.9em;word-break:break-all}`;

/** Security headers for every page; consent pages also carry the library's own anti-framing headers. */
export function htmlHeaders(headers = new Headers()): Headers {
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.append("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("Cache-Control", "no-store");
  return headers;
}

function layout(title: string, body: string): string {
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title><style>${STYLE}</style></head><body><main><div class="card">${body}</div></main></body></html>`;
}

export function homePage(baseUrl: string): string {
  return layout(
    "One AI Memory",
    `<h1>One AI Memory</h1>
<p>Server MCP attivo. Per collegare un assistente, aggiungi questo indirizzo come connettore personalizzato:</p>
<p><code>${escapeHtml(baseUrl)}/mcp</code></p>
<p class="muted">L'accesso richiede il consenso su questa pagina e il login con l'unico account GitHub autorizzato.</p>`,
  );
}

export function messagePage(title: string, message: string): string {
  return layout(title, `<h1>${escapeHtml(title)}</h1><p>${escapeHtml(message)}</p>`);
}

export function consentPage(details: ConsentDescription, handle: string): string {
  const name = escapeHtml(details.clientName);
  const origin = details.clientDomain
    ? `Pubblicata da <strong>${escapeHtml(details.clientDomain)}</strong>.`
    : "Questa app si è registrata da sola: il suo nome non è verificato.";
  const loopback = details.redirectIsLoopback
    ? `<p class="warn"><strong>L'accesso andrà a un programma sul tuo computer.</strong> Continua solo se hai appena avviato tu il collegamento da quel programma.</p>`
    : "";
  return layout(
    `Collegare ${details.clientName}?`,
    `<h1>Collegare «${name}» alla tua memoria condivisa?</h1>
<p>${origin} L'accesso verrà inviato a <strong>${escapeHtml(details.redirectHost)}</strong>.</p>
${loopback}
<form method="post">
  <input type="hidden" name="handle" value="${escapeHtml(handle)}">
  <label>Nome di questa connessione
    <input type="text" name="label" value="${name}" maxlength="40" required>
  </label>
  <p class="muted">Comparirà nella cronologia di ogni modifica, per esempio «Claude lavoro», «Claude personale», «ChatGPT».</p>
  <fieldset><legend>Permessi</legend>
    <label><input type="checkbox" checked disabled> Leggere la memoria</label>
    <label><input type="checkbox" name="write" value="on" checked> Aggiungere e modificare la memoria</label>
  </fieldset>
  <p class="muted">Dopo aver consentito accederai con GitHub: solo l'account autorizzato può completare il collegamento.</p>
  <div class="row">
    <button class="primary" name="decision" value="approve">Consenti e accedi con GitHub</button>
    <button name="decision" value="deny">Rifiuta</button>
  </div>
</form>`,
  );
}
