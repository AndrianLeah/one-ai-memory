import squirrel from "../assets/squirrel.svg";

const REASONS: Record<string, string> = {
  negato: "Questo account GitHub non è autorizzato ad aprire questa memoria.",
  scaduto: "L'accesso è scaduto o è stato aperto da un'altra scheda. Riprova.",
  annullato: "Hai annullato l'accesso su GitHub.",
};

export function LoginPage() {
  const reason = new URLSearchParams(location.search).get("accesso");
  const message = reason ? REASONS[reason] : undefined;
  return (
    <div className="login">
      <main className="login-card">
        <img className="login-logo" src={squirrel} alt="" width={128} height={128} />
        <h1>One AI Memory</h1>
        <p className="login-lede">La memoria condivisa dei tuoi assistenti AI.</p>
        {message && (
          <p className="login-error" role="alert">
            {message}
          </p>
        )}
        <a className="btn btn-ink btn-block" href="/login">
          Accedi con GitHub
        </a>
        <p className="login-note">Solo l'account GitHub autorizzato può entrare.</p>
      </main>
      <p className="login-motto">Come uno scoiattolo, mette da parte ciò che conta e lo ritrova quando serve.</p>
    </div>
  );
}
