/** The few HTML pages the server renders itself: the consent page for a new assistant, and messages. */

import type { ConsentDescription } from "@cloudflare/workers-oauth-provider";

export const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const STYLE = `
:root{color-scheme:light;--bg:#f1ede4;--card:#faf8f3;--raised:#fffefb;--fg:#0b0b0c;--soft:#4d4940;--muted:#69645a;--line:rgb(11 11 12/.15);--accent:#4c57be;--on-accent:#fff;--warn:#87560f;--warn-bg:#fbf0dc}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--bg:#111114;--card:#18181d;--raised:#1e1e24;--fg:#efe9dc;--soft:#bcb5a7;--muted:#958f82;--line:rgb(239 233 220/.17);--accent:#8e99f4;--on-accent:#0b0b0c;--warn:#edbe6e;--warn-bg:#3a2e17}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:540px;margin:56px auto;padding:0 16px}.card{background:var(--card);border:1px solid var(--line);border-radius:24px;padding:32px 30px}
h1{font:500 1.75rem/1.2 ui-serif,Georgia,"Times New Roman",serif;letter-spacing:-.01em;margin:0 0 14px}p{margin:0 0 12px;color:var(--soft)}strong{color:var(--fg)}
.muted{color:var(--muted);font-size:.9rem}.warn{color:var(--warn);background:var(--warn-bg);padding:10px 14px;border-radius:12px}
label{display:block;margin:0 0 10px;color:var(--fg);font-weight:500}input[type=text]{width:100%;margin-top:6px;padding:9px 12px;border:1px solid var(--line);border-radius:12px;background:var(--raised);color:inherit;font:inherit;font-weight:400}
input[type=checkbox]{accent-color:var(--accent);margin-right:8px}fieldset{border:1px solid var(--line);border-radius:14px;padding:12px 16px;margin:18px 0}legend{padding:0 6px;color:var(--muted);font-size:.9rem}
.row{display:flex;gap:10px;margin-top:22px;flex-wrap:wrap}button{font:inherit;font-weight:600;padding:10px 18px;border-radius:12px;border:1px solid var(--line);background:var(--raised);color:inherit;cursor:pointer}
button.primary{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}:focus-visible{outline:2px solid var(--accent);outline-offset:2px}code{font-size:.9em;word-break:break-all}`;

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
