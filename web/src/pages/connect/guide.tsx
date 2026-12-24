/** The guide of one app: its numbered steps, the live check, the ways to do it by hand, and its notes. */

import { ArrowUpRight, ChevronDown } from "lucide-react";
import { type MouseEvent, type ReactNode, useId, useState } from "react";
import { appsOf, type Client, type ClientId, clientDescription, clientSubtitle, type Copy, type Step, type Text } from "../../clients.ts";
import { Snippet } from "../../components/snippet.tsx";
import { NewTabLink, withNodes } from "../../components/ui.tsx";
import { useT } from "../../i18n/index.ts";
import { ClientAvatar } from "./avatar.tsx";
import { ConnectionCheck } from "./check.tsx";
import { type CreatedToken, TokenForm } from "./token-form.tsx";

export function GuideView({
  client,
  mcpUrl,
  inSetup,
  onPlace,
}: {
  client: Client;
  mcpUrl: string;
  inSetup: boolean;
  onPlace: (event: MouseEvent<HTMLAnchorElement>, id: ClientId) => void;
}) {
  const t = useT();
  const titleId = useId();
  const [token, setToken] = useState<CreatedToken | null>(null);
  const guide = client.guide(mcpUrl, t);
  const apps = appsOf(client.group);

  return (
    <section className="client-detail" aria-labelledby={titleId}>
      <nav className="client-places" aria-label={t(`connect.group.${client.group}`)}>
        {apps.map((app) => (
          <a
            key={app.id}
            href={`#${app.id}`}
            className={app.id === client.id ? "active" : undefined}
            aria-current={app.id === client.id ? "page" : undefined}
            onClick={(event) => onPlace(event, app.id)}
          >
            {app.name(t)}
          </a>
        ))}
      </nav>
      <header className="client-head">
        <ClientAvatar client={client} size={40} />
        <div>
          <h2 id={titleId} className="client-name">
            {client.name(t)}
          </h2>
          <p className="client-desc">{clientDescription(client, t)}</p>
          {/* How much it takes, and where it runs. */}
          <p className="client-effort">
            {t(`connect.effort.${client.effort}`)} · {clientSubtitle(client, t)}
          </p>
        </div>
      </header>

      <ol className="client-steps" role="list">
        {guide.steps.map((step, i) => (
          <StepItem key={i} n={i + 1} step={step} token={token} onToken={setToken} />
        ))}
      </ol>

      <ConnectionCheck client={client} kind={guide.check} tokenId={token?.id ?? null} inSetup={inSetup} />

      {guide.manual && (
        <details className="client-manual">
          <summary>
            <span>{t("connect.manual")}</span>
            <ChevronDown size={16} aria-hidden />
          </summary>
          <div className="client-manual-body">
            {guide.manual.map((manual, i) => (
              <div key={i} className="client-code">
                <h3 className="client-label">
                  <RichText value={manual.label} />
                </h3>
                {manual.snippets.map((snippet) => (
                  <Snippet key={snippet} value={snippet} />
                ))}
                {manual.after && (
                  <p className="client-after">
                    <RichText value={manual.after} />
                  </p>
                )}
              </div>
            ))}
          </div>
        </details>
      )}

      {guide.note && (
        <div className="client-note">
          {guide.note.lead && (
            <p className="client-note-lead">
              <RichText value={guide.note.lead} />
            </p>
          )}
          {guide.note.lines.map((line, i) => (
            <p key={i}>
              <RichText value={line} />
            </p>
          ))}
        </div>
      )}
    </section>
  );
}

function StepItem({ n, step, token, onToken }: { n: number; step: Step; token: CreatedToken | null; onToken: (token: CreatedToken) => void }) {
  const t = useT();
  const uses = step.uses && token ? step.uses(token.value) : [];
  const copies: Copy[] = [...(step.copy ?? []), ...uses];
  return (
    <li>
      <span className="client-step-n" aria-hidden>
        {n}
      </span>
      <div className="client-step-body">
        <p className="client-step-title">
          <RichText value={step.title} />
        </p>
        {step.text && (
          <p className="client-step-text">
            <RichText value={step.text} />
          </p>
        )}
        {uses.length > 0 && <p className="client-step-text">{t("connect.token.onlyNow")}</p>}
        {(step.action || step.token || copies.length > 0) && (
          <div className="client-step-extra">
            {step.action && (
              <OutLink href={step.action.href} className="btn btn-primary client-step-action">
                {step.action.label}
                <ArrowUpRight size={16} aria-hidden />
              </OutLink>
            )}
            {step.token && <TokenForm name={step.token.name} token={token} onCreated={onToken} />}
            {copies.map((copy, i) => (
              <Snippet key={i} value={copy.value} prose={copy.prose} primary={copy.primary} shown={copy.shown} />
            ))}
          </div>
        )}
      </div>
    </li>
  );
}

/** https links open in a new tab; app links (cursor:, vscode:, lmstudio:) stay plain. */
function OutLink({ href, className, children }: { href: string; className: string; children: ReactNode }) {
  if (!href.startsWith("https://")) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }
  return (
    <NewTabLink href={href} className={className}>
      {children}
    </NewTabLink>
  );
}

/** A text with {placeholders} shown as inline code. */
function RichText({ value }: { value: Text }) {
  if (typeof value === "string") return value;
  return withNodes(value.text, Object.fromEntries(Object.entries(value.code).map(([name, code]) => [name, <code>{code}</code>])));
}
