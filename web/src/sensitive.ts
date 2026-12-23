/** The kinds of sensitive data the server warns about, in the interface's words. No JSX: Node tests it. */

import type { SensitiveKind } from "../../src/api-types.ts";
import { type MessageKey, t } from "./i18n/translate.ts";

/** The server names what it found in English (src/guard.ts); the interface says it in its own language. */
const KINDS: Record<SensitiveKind, MessageKey> = {
  "a private key": "app.sensitive.kind.privateKey",
  "a GitHub token": "app.sensitive.kind.githubToken",
  "a One AI Memory token": "app.sensitive.kind.memoryToken",
  "an OpenAI/Anthropic-style API key": "app.sensitive.kind.apiKey",
  "an AWS access key": "app.sensitive.kind.awsKey",
  "a Google API key": "app.sensitive.kind.googleKey",
  "a Slack token": "app.sensitive.kind.slackToken",
  "a Stripe live key": "app.sensitive.kind.stripeKey",
  "a JSON Web Token": "app.sensitive.kind.jwt",
  "a password": "app.sensitive.kind.password",
  "a payment card number": "app.sensitive.kind.card",
  "an IBAN": "app.sensitive.kind.iban",
  "an Italian tax code (codice fiscale)": "app.sensitive.kind.taxCode",
};

/** What the server found, in the interface's language; null for a kind this interface doesn't know. */
export function sensitiveName(kind: string): string | null {
  return Object.hasOwn(KINDS, kind) ? t(KINDS[kind as SensitiveKind]) : null;
}
