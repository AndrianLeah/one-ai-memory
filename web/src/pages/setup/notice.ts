/** What the query string says after GitHub sends the owner back to the wizard, and where an app made by mistake is deleted. */

export type SimpleNotice = "expired" | "failed" | "denied" | "signinExpired" | "cancelled";

/** The app was created under another GitHub account: what it is called and where, to delete it. */
export interface WrongAccount {
  kind: "wrongAccount";
  /** The app's slug. */
  app: string | null;
  /** The account (user or organization) it was created under. */
  account: string | null;
  organization: boolean;
}

export type Notice = { kind: SimpleNotice } | WrongAccount;

/** The query parameters of the notices: dropped from the address once read. */
export const NOTICE_PARAMS = ["setup", "app", "account", "type", "signin"];

/** GitHub names: letters, digits and hyphens. Anything else in the address is ignored. */
const GITHUB_NAME = /^[A-Za-z0-9-]{1,100}$/;

/** Redirects from GitHub say what went wrong in the query string (src/setup/ and the sign-in in src/session.ts). */
export function noticeIn(search: string): Notice | null {
  const params = new URLSearchParams(search);
  const name = (key: string): string | null => {
    const value = params.get(key);
    return value && GITHUB_NAME.test(value) ? value : null;
  };
  switch (params.get("setup")) {
    case "expired":
      return { kind: "expired" };
    case "failed":
      return { kind: "failed" };
    case "wrong_account":
      return { kind: "wrongAccount", app: name("app"), account: name("account"), organization: params.get("type") === "Organization" };
  }
  switch (params.get("signin")) {
    case "denied":
      return { kind: "denied" };
    case "expired":
      return { kind: "signinExpired" };
    case "cancelled":
      return { kind: "cancelled" };
  }
  return null;
}

/** Where to delete an app created under the wrong account (its "Advanced" settings on GitHub). */
export function wrongAppUrl({ app, account, organization }: WrongAccount): string | null {
  if (!app) return null;
  if (organization) return account ? `https://github.com/organizations/${account}/settings/apps/${app}/advanced` : null;
  return `https://github.com/settings/apps/${app}/advanced`;
}
