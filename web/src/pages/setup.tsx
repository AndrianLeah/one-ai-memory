/**
 * The installation wizard (design/mockup/*-06-installazione-*.png). app.tsx shows it
 * while GET /api/setup says mode "wizard" and a step other than "done"; each step
 * talks to src/setup.ts and then calls reload(), so the server says where we are.
 */

import { ArrowUpRight, Check, ChevronDown, Plus, X } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { ApiError, request, type SetupStatus } from "../api.ts";
import squirrelSmall from "../assets/squirrel-small.webp";
import { StarInvite } from "../components/credits.tsx";
import { Button, ErrorNote, IconButton, Segmented, Tag, Toasts, withNodes } from "../components/ui.tsx";
import { LANGUAGES, type MessageKey, setLang, tn, useLang, useT } from "../i18n/index.ts";
import { setupEn } from "../i18n/messages/setup.en.ts";
import { setupIt } from "../i18n/messages/setup.it.ts";
import { dropParams } from "../router.ts";
import { ClientPicker } from "./connect.tsx";
import "../styles/setup.css";

type Wizard = Extract<SetupStatus, { mode: "wizard" }>;
type StepProps = { status: Wizard; reload: () => void };

/** The four steps of the rail; "signin" is still step 1 (the app exists, the owner is not in yet). */
const STEP_NUMBER: Record<Wizard["step"], number> = { github: 1, signin: 1, repo: 2, profile: 3, connect: 4, done: 4 };

const RAIL: ReadonlyArray<{ name: MessageKey; sub: MessageKey }> = [
  { name: "setup.step1.name", sub: "setup.step1.sub" },
  { name: "setup.step2.name", sub: "setup.step2.sub" },
  { name: "setup.step3.name", sub: "setup.step3.sub" },
  { name: "setup.step4.name", sub: "setup.step4.sub" },
];

export function SetupPage({ status, reload }: { status: SetupStatus; reload: () => void }) {
  const t = useT();
  const lang = useLang();
  // Read once, then kept here: the address loses its ?setup=… / ?signin=… right away.
  const [notice, setNotice] = useState<Notice | null>(readNotice);
  const installation = useInstallationReturn(status, reload);

  useEffect(() => {
    document.title = t("setup.documentTitle");
  }, [t, lang]);

  useEffect(() => dropParams(NOTICE_PARAMS), []);

  if (status.mode !== "wizard") return null;

  const dismissNotice = () => setNotice(null);
  const wrongAccount = notice?.kind === "wrongAccount" ? notice : null;

  return (
    <div className="setup">
      <header className="setup-top">
        <span className="brand setup-brand">
          <img src={squirrelSmall} alt="" width={32} height={32} />
          <span>One AI Memory</span>
        </span>
        <div className="setup-top-end">
          <span className="setup-duration">{t("setup.top.duration")}</span>
          <div className="setup-lang">
            <Segmented
              small
              value={lang}
              options={LANGUAGES.map((language) => ({ value: language.code, label: <span lang={language.code}>{language.name}</span> }))}
              onChange={setLang}
              label={t("setup.top.language")}
            />
          </div>
        </div>
      </header>

      <div className="setup-main">
        <Rail status={status} />
        <div className="setup-column">
          <main id="main" className="card setup-card">
            {notice && notice.kind !== "wrongAccount" && <NoticeBar notice={notice.kind} login={status.ownerLogin} onDismiss={dismissNotice} />}
            <StepBody status={status} reload={reload} wrongAccount={wrongAccount} installation={installation} />
          </main>
          {(status.step === "connect" || status.step === "done") && <StarInvite />}
        </div>
      </div>
      <Toasts />
    </div>
  );
}

function StepBody({ status, reload, wrongAccount, installation }: StepProps & { wrongAccount: WrongAccount | null; installation: InstallationReturn }) {
  switch (status.step) {
    case "github":
      return <GithubStep status={status} reload={reload} wrongAccount={wrongAccount} />;
    case "signin":
      return <SigninStep status={status} />;
    case "repo":
      return <RepoStep status={status} reload={reload} installation={installation} />;
    case "profile":
      return <ProfileStep status={status} reload={reload} />;
    case "connect":
    case "done":
      return <ConnectStep status={status} />;
  }
}

// ---- frame ---------------------------------------------------------------------------

function Rail({ status }: { status: Wizard }) {
  const t = useT();
  const current = STEP_NUMBER[status.step];
  const repoName = status.repo?.split("/").pop();
  return (
    <aside className="setup-rail">
      <h1 className="setup-rail-title">{t("setup.rail.title")}</h1>
      <p className="setup-rail-lede">{t("setup.rail.lede")}</p>
      <ol className="setup-steps" aria-label={t("setup.rail.steps")}>
        {RAIL.map((step, index) => {
          const n = index + 1;
          const state = n < current ? "done" : n === current ? "current" : "todo";
          let sub = t(step.sub);
          if (state === "done" && n === 1 && status.app) sub = t("setup.step1.subDone", { name: status.app.name });
          if (state === "done" && n === 2 && repoName) sub = t("setup.step2.subDone", { repo: repoName });
          return (
            <li key={n} className={`setup-step is-${state}`} aria-current={state === "current" ? "step" : undefined}>
              <Mark n={n} done={state === "done"} />
              <span className="setup-step-text">
                <span className="setup-step-name">
                  {t(step.name)}
                  {state === "done" && <span className="sr-only"> {t("setup.rail.done")}</span>}
                </span>
                <span className="setup-step-sub">{sub}</span>
              </span>
            </li>
          );
        })}
      </ol>
      <p className="setup-rail-note">{t("setup.rail.note")}</p>
    </aside>
  );
}

function Mark({ n, done }: { n: number; done: boolean }) {
  return (
    <span className="setup-mark" aria-hidden>
      {done ? <Check size={12} strokeWidth={3} /> : n}
    </span>
  );
}

function StepHead({ n, title, lede }: { n: number; title: string; lede: string }) {
  const t = useT();
  return (
    <header className="setup-head">
      <p className="eyebrow eyebrow-accent">{t("setup.eyebrow", { n })}</p>
      <h2 className="setup-title">{title}</h2>
      <p className="setup-lede">{lede}</p>
    </header>
  );
}

type SimpleNotice = "expired" | "failed" | "denied" | "signinExpired" | "cancelled";

/** The app was created under another GitHub account: what it is called and where, to delete it. */
interface WrongAccount {
  kind: "wrongAccount";
  /** The app's slug. */
  app: string | null;
  /** The account (user or organization) it was created under. */
  account: string | null;
  organization: boolean;
}

type Notice = { kind: SimpleNotice } | WrongAccount;

/** The query parameters of the notices: dropped from the address once read. */
const NOTICE_PARAMS = ["setup", "app", "account", "type", "signin"];

/** GitHub names: letters, digits and hyphens. Anything else in the address is ignored. */
const GITHUB_NAME = /^[A-Za-z0-9-]{1,100}$/;

/** Redirects from GitHub say what went wrong in the query string (src/setup.ts and the sign-in in src/web.ts). */
function readNotice(): Notice | null {
  const params = new URLSearchParams(location.search);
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

function NoticeBar({ notice, login, onDismiss }: { notice: SimpleNotice; login: string | null; onDismiss: () => void }) {
  const t = useT();
  const text: Record<SimpleNotice, string> = {
    expired: t("setup.notice.expired"),
    failed: t("setup.notice.failed"),
    denied: login ? t("setup.notice.denied", { login }) : t("setup.notice.deniedAny"),
    signinExpired: t("setup.notice.signinExpired"),
    cancelled: t("setup.notice.cancelled"),
  };
  return (
    <div className="setup-notice" role="alert">
      <p>{text[notice]}</p>
      <IconButton label={t("setup.notice.dismiss")} onClick={onDismiss}>
        <X size={16} />
      </IconButton>
    </div>
  );
}

// ---- small pieces --------------------------------------------------------------------

function NewTabLink({ href, className, onClick, children }: { href: string; className?: string; onClick?: () => void; children: ReactNode }) {
  const t = useT();
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className} onClick={onClick}>
      {children}
      <span className="sr-only"> {t("setup.newTab")}</span>
    </a>
  );
}

function InfoBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="setup-info">
      <h3>{title}</h3>
      <p>{children}</p>
    </section>
  );
}

function Alert({ tone, title, children }: { tone: "warning" | "danger"; title: string; children: ReactNode }) {
  return (
    <section className={`setup-alert setup-alert-${tone}`} role="alert">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function Footnote({ muted = false, children }: { muted?: boolean; children: ReactNode }) {
  return (
    <p className={`setup-footnote${muted ? " is-muted" : ""}`}>
      <span className="setup-dot" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

/**
 * Runs a request for a step. On success the step calls reload() and stays busy until
 * the new status arrives (it usually moves to another step); a 401 means the session
 * is gone, and reloading the page brings back the "sign in" step.
 */
function useAction(status: Wizard) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<Error | null>(null);
  useEffect(() => setBusy(null), [status]);

  async function run(name: string, action: () => Promise<unknown>, then: () => void): Promise<void> {
    setBusy(name);
    setError(null);
    try {
      await action();
    } catch (caught) {
      if (caught instanceof ApiError && caught.signedOut) {
        location.assign("/");
        return;
      }
      setError(caught instanceof Error ? caught : new Error(String(caught)));
      setBusy(null);
      return;
    }
    then();
    // Should the new status never come (network down), give the buttons back.
    window.setTimeout(() => setBusy((current) => (current === name ? null : current)), 15000);
  }

  return { busy, error, run };
}

interface InstallationReturn {
  /** The installation GitHub sent back is being checked. */
  checking: boolean;
  error: Error | null;
}

/** Set once the page has sent GitHub's installation_id: StrictMode runs effects twice. */
let installationSent = false;

/**
 * After installing (or changing) the app, GitHub comes back to
 * /?installation_id=<n>&setup_action=install|update: once signed in, the page hands the
 * id to the server, which checks that installation, then takes the new status. Busy and
 * error belong to the status they were for, so a new status clears both.
 */
function useInstallationReturn(status: SetupStatus, reload: () => void): InstallationReturn {
  const [pending, setPending] = useState<{ status: SetupStatus; error: Error | null } | null>(null);
  const signedIn = status.mode === "wizard" && status.signedIn;

  useEffect(() => {
    if (!signedIn || installationSent) return;
    const id = new URLSearchParams(location.search).get("installation_id") ?? "";
    if (!/^[1-9]\d{0,14}$/.test(id)) return;
    installationSent = true;
    dropParams(["installation_id", "setup_action"]);
    setPending({ status, error: null });
    request<SetupStatus>("POST", "/api/setup/recheck", { installationId: Number(id) }).then(
      () => {
        reload();
        // Should the new status never come (network down), give the button back.
        window.setTimeout(() => setPending(null), 15000);
      },
      (caught: unknown) => {
        if (caught instanceof ApiError && caught.signedOut) {
          location.assign("/");
          return;
        }
        setPending({ status, error: caught instanceof Error ? caught : new Error(String(caught)) });
      },
    );
  }, [signedIn, status, reload]);

  const current = pending?.status === status ? pending : null;
  return { checking: !!current && !current.error, error: current?.error ?? null };
}

// ---- step 1: GitHub ------------------------------------------------------------------

interface ManifestForm {
  action: string;
  manifest: string;
}

/** Where to delete an app created under the wrong account (its "Advanced" settings on GitHub). */
function wrongAppUrl({ app, account, organization }: WrongAccount): string | null {
  if (!app) return null;
  if (organization) return account ? `https://github.com/organizations/${account}/settings/apps/${app}/advanced` : null;
  return `https://github.com/settings/apps/${app}/advanced`;
}

function GithubStep({ status, reload, wrongAccount }: StepProps & { wrongAccount: WrongAccount | null }) {
  const t = useT();
  const lang = useLang();
  const owner = useAction(status);
  const create = useAction(status);
  const formRef = useRef<HTMLFormElement>(null);
  const manifestRef = useRef<HTMLInputElement>(null);
  const login = status.ownerLogin;
  const deleteUrl = wrongAccount && wrongAppUrl(wrongAccount);

  /**
   * GitHub's manifest flow wants a POST from the browser itself. Each request for the form
   * starts a new state (and cookie) on the server, so it is asked for only on a click: the
   * page fills the hidden form with the answer and sends it.
   */
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    let exists = false;
    void create.run(
      "create",
      async () => {
        try {
          const prepared = await request<ManifestForm>("POST", "/api/setup/github", { lang });
          if (manifestRef.current) manifestRef.current.value = prepared.manifest;
          form.action = prepared.action;
        } catch (caught) {
          // The app is there already (created from another tab, say): the status says what comes next.
          if (caught instanceof ApiError && caught.status === 409 && caught.data.code === "app_exists") exists = true;
          else throw caught;
        }
      },
      () => (exists ? reload() : form.submit()),
    );
  };
  const retry = () => formRef.current?.requestSubmit();

  return (
    <>
      <StepHead n={1} title={t("setup.github.title")} lede={t("setup.github.lede")} />

      {wrongAccount && (
        <Alert tone="danger" title={t("setup.wrongAccount.title")}>
          <p>
            {wrongAccount.account && `${t("setup.wrongAccount.where", { account: wrongAccount.account })} `}
            {login ? t("setup.wrongAccount.text", { login }) : t("setup.wrongAccount.textAny")}
          </p>
          {deleteUrl && (
            <p>
              <NewTabLink href={deleteUrl} className="setup-link">
                {t("setup.wrongAccount.delete")}
                <ArrowUpRight size={15} aria-hidden />
              </NewTabLink>
            </p>
          )}
        </Alert>
      )}

      {status.error === "app_gone" && (
        <Alert tone="warning" title={t("setup.appGone.title")}>
          <p>{t("setup.appGone.text")}</p>
        </Alert>
      )}

      {status.ownerMissing ? (
        <Alert tone="warning" title={t("setup.owner.title")}>
          <p>{t("setup.owner.text")}</p>
          <ol className="setup-howto">
            <li>{t("setup.owner.step1")}</li>
            <li>{withNodes(t("setup.owner.step2"), { name: <code>OWNER_GITHUB_LOGIN</code> })}</li>
            <li>{t("setup.owner.step3")}</li>
          </ol>
          <Button kind="secondary" busy={owner.busy === "owner"} onClick={() => owner.run("owner", async () => undefined, reload)}>
            {t("setup.owner.recheck")}
          </Button>
        </Alert>
      ) : (
        <>
          <section className="setup-callout">
            <div className="setup-callout-text">
              <h3>{t("setup.github.boxTitle")}</h3>
              <p>{t("setup.github.boxText")}</p>
            </div>
            {/* A real form, filled on the click (see submit): its action is GitHub's page. */}
            <form ref={formRef} method="post" onSubmit={submit}>
              <input ref={manifestRef} type="hidden" name="manifest" />
              <button type="submit" className="btn btn-primary setup-cta" disabled={!!create.busy} aria-busy={create.busy ? true : undefined}>
                {t("setup.github.create")}
                <ArrowUpRight size={16} aria-hidden />
              </button>
              <span className="sr-only" role="status">
                {create.busy ? t("setup.github.preparing") : ""}
              </span>
            </form>
          </section>
          <p className="setup-callout-hint">{t("setup.github.nameHint")}</p>
        </>
      )}

      {create.error && <ErrorNote error={create.error} onRetry={retry} />}

      <InfoBox title={t("setup.github.canDoTitle")}>{t("setup.github.canDoText")}</InfoBox>

      <div className="setup-foot">
        <div className="setup-notes">
          {login && <Footnote>{t("setup.github.owner", { login })}</Footnote>}
          {!status.ownerMissing && <Footnote muted>{t("setup.github.memoryLang")}</Footnote>}
        </div>
      </div>
    </>
  );
}

function SigninStep({ status }: { status: Wizard }) {
  const t = useT();
  const login = status.ownerLogin;
  return (
    <>
      <StepHead n={1} title={t("setup.signin.title")} lede={t("setup.signin.lede")} />
      <section className="setup-callout">
        <div className="setup-callout-text">
          <h3>{t("setup.signin.boxTitle")}</h3>
          <p>{login ? t("setup.signin.boxText", { login }) : t("setup.signin.boxTextAny")}</p>
        </div>
        {/* Full page navigation: the sign-in goes through GitHub and comes back to /. */}
        <a className="btn btn-primary setup-cta" href="/login">
          {t("setup.signin.button")}
        </a>
      </section>
    </>
  );
}

// ---- step 2: the memory repository ---------------------------------------------------

const CREATED_KEY = "oam-setup-repo-created";

function readCreated(): boolean {
  try {
    return sessionStorage.getItem(CREATED_KEY) === "1";
  } catch {
    return false;
  }
}

function repoNameOf(newRepoUrl: string): string | null {
  try {
    return new URL(newRepoUrl).searchParams.get("name");
  } catch {
    return null;
  }
}

/** The installations page, when the status does not know which installation it is. */
const INSTALLATIONS_URL = "https://github.com/settings/installations";

function RepoStep({ status, reload, installation }: StepProps & { installation: InstallationReturn }) {
  const t = useT();
  const action = useAction(status);
  const [created, setCreated] = useState(readCreated);
  const repoName = repoNameOf(status.newRepoUrl);
  const login = status.ownerLogin;
  const choosing = status.repoCandidates.length > 1;
  // The owner may come back from GitHub without its redirect: checking is always at hand.
  const canRecheck = status.signedIn;
  const checking = action.busy === "recheck" || installation.checking;
  const error = action.error ?? installation.error;
  // Once the repository exists (or GitHub already answered), giving access is what is left.
  const installState = created || status.error ? "current" : "todo";

  const markCreated = () => {
    setCreated(true);
    try {
      sessionStorage.setItem(CREATED_KEY, "1");
    } catch {
      // only a visual aid
    }
  };
  const recheck = () => action.run("recheck", () => request("POST", "/api/setup/recheck"), reload);

  return (
    <>
      <StepHead n={2} title={t("setup.repo.title")} lede={t("setup.repo.lede")} />

      {status.error === "repo_public" && (
        <Alert tone="warning" title={t("setup.repo.public.title")}>
          {status.publicRepos.length > 0 && (
            <>
              <p>{tn("setup.repo.public.text", status.publicRepos.length)}</p>
              <ul className="setup-repos">
                {status.publicRepos.map((repo) => (
                  <li key={repo}>
                    <code>{repo}</code>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p>
            {withNodes(t("setup.repo.public.fix"), {
              create: (
                <NewTabLink href={status.newRepoUrl} className="setup-link" onClick={markCreated}>
                  {t("setup.repo.public.create")}
                </NewTabLink>
              ),
            })}
          </p>
        </Alert>
      )}
      {status.error === "no_repo" && (
        <Alert tone="warning" title={t("setup.repo.noRepo.title")}>
          <p>{t("setup.repo.noRepo.text")}</p>
        </Alert>
      )}
      {status.error === "all_repos" && (
        <Alert tone="warning" title={t("setup.repo.allRepos.title")}>
          <p>{t("setup.repo.allRepos.text")}</p>
          <ol className="setup-howto">
            <li>
              {withNodes(t("setup.repo.allRepos.step1"), {
                open: (
                  <NewTabLink href={status.installationUrl ?? INSTALLATIONS_URL} className="setup-link">
                    {t("setup.repo.allRepos.open")}
                    <ArrowUpRight size={15} aria-hidden />
                  </NewTabLink>
                ),
              })}
            </li>
            <li>{t("setup.repo.allRepos.step2")}</li>
            <li>{t("setup.repo.allRepos.step3")}</li>
          </ol>
        </Alert>
      )}
      {status.error === "wrong_install" && (
        <Alert tone="danger" title={t("setup.repo.wrongInstall.title")}>
          <p>{login ? t("setup.repo.wrongInstall.text", { login }) : t("setup.repo.wrongInstall.textAny")}</p>
        </Alert>
      )}
      {status.error === "copy_check_failed" && (
        <Alert tone="warning" title={t("setup.repo.checkFailed.title")}>
          <p>{t("setup.repo.checkFailed.text")}</p>
        </Alert>
      )}
      {status.error === "too_many_repos" && (
        <Alert tone="warning" title={t("setup.repo.tooMany.title")}>
          <p>{t("setup.repo.tooMany.text")}</p>
        </Alert>
      )}

      {choosing ? (
        <RepoChoice status={status} reload={reload} action={action} />
      ) : (
        <ol className="setup-tasks">
          <li className={`setup-task is-${created ? "done" : installState === "current" ? "todo" : "current"}`}>
            <Mark n={1} done={created} />
            <div className="setup-task-text">
              <h3>{t("setup.repo.create.title")}</h3>
              <p>{created && repoName ? t("setup.repo.create.done", { name: repoName }) : t("setup.repo.create.hint")}</p>
            </div>
            <div className="setup-task-action">
              {created ? (
                <Tag tone="success">{t("setup.repo.doneTag")}</Tag>
              ) : (
                <NewTabLink href={status.newRepoUrl} className={`btn ${installState === "current" ? "btn-secondary" : "btn-primary"}`} onClick={markCreated}>
                  {t("setup.repo.openGithub")}
                  <ArrowUpRight size={16} aria-hidden />
                </NewTabLink>
              )}
            </div>
          </li>
          <li className={`setup-task is-${installState}`}>
            <Mark n={2} done={false} />
            <div className="setup-task-text">
              <h3>{t("setup.repo.install.title")}</h3>
              <p>{t("setup.repo.install.hint")}</p>
            </div>
            {status.installUrl && (
              <div className="setup-task-action">
                {/* Same tab: GitHub sends the browser back to / once the app is installed. */}
                <a href={status.installUrl} className={`btn ${installState === "current" ? "btn-primary" : "btn-secondary"}`}>
                  {t("setup.repo.openGithub")}
                  <ArrowUpRight size={16} aria-hidden />
                </a>
              </div>
            )}
          </li>
        </ol>
      )}

      <InfoBox title={t("setup.repo.whatTitle")}>{t("setup.repo.whatText")}</InfoBox>

      {error && <ErrorNote error={error} />}

      <div className="setup-foot">
        <div className="setup-notes">
          <Footnote>{t("setup.repo.auto")}</Footnote>
        </div>
        {canRecheck && (
          <Button kind="ghost" busy={checking} disabled={!!action.busy} onClick={recheck}>
            {t("setup.repo.recheck")}
          </Button>
        )}
      </div>
    </>
  );
}

function RepoChoice({ status, reload, action }: StepProps & { action: ReturnType<typeof useAction> }) {
  const t = useT();
  const id = useId();
  const [picked, setPicked] = useState<string | null>(null);
  const choose = () => {
    if (picked) void action.run("repo", () => request("POST", "/api/setup/repo", { repo: picked }), reload);
  };
  return (
    <section className="setup-choice">
      <h3 id={`${id}-title`}>{t("setup.repo.choose.title")}</h3>
      <p>{t("setup.repo.choose.text")}</p>
      <div className="setup-options" role="radiogroup" aria-labelledby={`${id}-title`}>
        {status.repoCandidates.map((repo) => (
          <label key={repo} className={`setup-option${picked === repo ? " is-on" : ""}`}>
            <input type="radio" className="setup-radio" name={`${id}-repo`} value={repo} checked={picked === repo} onChange={() => setPicked(repo)} />
            <span className="mono">{repo}</span>
          </label>
        ))}
      </div>
      {status.publicRepos.length > 0 && <p className="setup-choice-note">{tn("setup.repo.choose.public", status.publicRepos.length)}</p>}
      <div>
        <Button kind="primary" disabled={!picked} busy={action.busy === "repo"} onClick={choose}>
          {t("setup.repo.choose.button")}
        </Button>
      </div>
    </section>
  );
}

// ---- step 3: introduce yourself ------------------------------------------------------

/** Languages the assistants can answer in, each with its own name. */
const ANSWER_LANGUAGES = [
  { code: "it", name: "Italiano" },
  { code: "en", name: "English" },
  { code: "es", name: "Español" },
  { code: "fr", name: "Français" },
  { code: "de", name: "Deutsch" },
  { code: "pt", name: "Português" },
] as const;

type AnswerLanguage = (typeof ANSWER_LANGUAGES)[number]["code"];
type SetupKey = keyof typeof setupIt;

/**
 * What goes into the memory is written in the memory's language (chosen at step 1),
 * whatever language the interface is in: those texts are read from that dictionary.
 */
type MemoryLang = "it" | "en";
const MEMORY_TEXTS: Record<MemoryLang, Record<SetupKey, string>> = { it: setupIt, en: setupEn };

function memoryText(lang: MemoryLang, key: SetupKey, values: Record<string, string> = {}): string {
  return MEMORY_TEXTS[lang][key].replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match);
}

const LANGUAGE_NAMES: Record<AnswerLanguage, SetupKey> = {
  it: "setup.memory.language.it",
  en: "setup.memory.language.en",
  es: "setup.memory.language.es",
  fr: "setup.memory.language.fr",
  de: "setup.memory.language.de",
  pt: "setup.memory.language.pt",
};

type StarterRule = "noSensitive" | "projectRules" | "concise";
const STARTER_RULES: Record<StarterRule, SetupKey> = {
  noSensitive: "setup.memory.noSensitive",
  projectRules: "setup.memory.projectRules",
  concise: "setup.memory.concise",
};

interface Rule {
  id: number;
  kind: "language" | StarterRule | "custom";
  /** Only for the owner's own rules. */
  text: string;
  checked: boolean;
}

const INITIAL_RULES: Rule[] = [
  { id: 1, kind: "language", text: "", checked: true },
  { id: 2, kind: "noSensitive", text: "", checked: true },
  { id: 3, kind: "projectRules", text: "", checked: true },
  { id: 4, kind: "concise", text: "", checked: false },
];

/**
 * What has been typed in step 3. app.tsx mounts the page again when the language
 * changes (key={lang}); the form starts again from here instead of from empty.
 */
let profileDraft: { name: string; work: string; answer: AnswerLanguage; rules: Rule[] } | null = null;

function ProfileStep({ status, reload }: StepProps) {
  const t = useT();
  const lang = useLang();
  const id = useId();
  const action = useAction(status);
  const memoryLang: MemoryLang = (status.lang ?? lang) === "it" ? "it" : "en";
  const [name, setName] = useState(profileDraft?.name ?? "");
  const [work, setWork] = useState(profileDraft?.work ?? "");
  const [answer, setAnswer] = useState<AnswerLanguage>(() => profileDraft?.answer ?? ANSWER_LANGUAGES.find((l) => l.code === lang)?.code ?? "en");
  const [rules, setRules] = useState<Rule[]>(profileDraft?.rules ?? INITIAL_RULES);
  // The rule just added gets the focus (not the ones restored from the draft).
  const [added, setAdded] = useState<number | null>(null);

  useEffect(() => {
    profileDraft = { name, work, answer, rules };
  }, [name, work, answer, rules]);

  const answerName = memoryText(memoryLang, LANGUAGE_NAMES[answer]);
  const textOf = (rule: Rule): string => {
    if (rule.kind === "custom") return rule.text;
    if (rule.kind === "language") return memoryText(memoryLang, "setup.memory.answerIn", { language: answerName });
    return memoryText(memoryLang, STARTER_RULES[rule.kind]);
  };
  const change = (ruleId: number, patch: Partial<Rule>) => setRules((list) => list.map((r) => (r.id === ruleId ? { ...r, ...patch } : r)));
  const addRule = () => {
    const ruleId = rules.reduce((max, rule) => Math.max(max, rule.id), 0) + 1;
    setRules([...rules, { id: ruleId, kind: "custom", text: "", checked: true }]);
    setAdded(ruleId);
  };
  const removeRule = (ruleId: number) => setRules((list) => list.filter((r) => r.id !== ruleId));

  const save = (event: FormEvent) => {
    event.preventDefault();
    const chosen = rules
      .filter((rule) => rule.checked)
      .map((rule) => textOf(rule).trim())
      .filter(Boolean);
    void action.run(
      "save",
      () => request("POST", "/api/setup/profile", { name: name.trim(), work: work.trim(), answerLanguage: answerName, rules: chosen }),
      reload,
    );
  };
  const skip = () => action.run("skip", () => request("POST", "/api/setup/profile", { skip: true }), reload);

  return (
    <>
      <StepHead n={3} title={t("setup.profile.title")} lede={t("setup.profile.lede")} />
      <form className="setup-form" onSubmit={save}>
        <div className="setup-fields">
          <label className="setup-field" htmlFor={`${id}-name`}>
            <span className="setup-label">{t("setup.profile.name")}</span>
            <input
              id={`${id}-name`}
              className="input setup-input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t("setup.profile.namePlaceholder")}
              autoComplete="name"
              maxLength={80}
            />
          </label>
          <label className="setup-field" htmlFor={`${id}-answer`}>
            <span className="setup-label">{t("setup.profile.answerLanguage")}</span>
            <span className="setup-select">
              <select id={`${id}-answer`} className="input setup-input" value={answer} onChange={(event) => setAnswer(event.target.value as AnswerLanguage)}>
                {ANSWER_LANGUAGES.map((language) => (
                  <option key={language.code} value={language.code} lang={language.code}>
                    {language.name}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} aria-hidden />
            </span>
          </label>
          <label className="setup-field setup-field-wide" htmlFor={`${id}-work`}>
            <span className="setup-label">{t("setup.profile.work")}</span>
            <input
              id={`${id}-work`}
              className="input setup-input"
              value={work}
              onChange={(event) => setWork(event.target.value)}
              placeholder={t("setup.profile.workPlaceholder")}
              maxLength={160}
            />
          </label>
        </div>

        <fieldset className="setup-rules">
          <legend className="setup-label">{t("setup.profile.rules")}</legend>
          <ul className="setup-rule-list" lang={memoryLang}>
            {rules.map((rule) =>
              rule.kind === "custom" ? (
                <li key={rule.id} className={`setup-rule setup-rule-own${rule.checked ? " is-on" : ""}`}>
                  <input
                    type="checkbox"
                    className="setup-check"
                    checked={rule.checked}
                    onChange={(event) => change(rule.id, { checked: event.target.checked })}
                    aria-label={rule.text || t("setup.profile.newRule")}
                  />
                  <input
                    className="setup-rule-input"
                    value={rule.text}
                    onChange={(event) => change(rule.id, { text: event.target.value })}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") event.preventDefault();
                    }}
                    placeholder={t("setup.profile.newRule")}
                    aria-label={t("setup.profile.newRule")}
                    maxLength={300}
                    autoFocus={rule.id === added}
                  />
                  <IconButton label={t("setup.profile.removeRule")} onClick={() => removeRule(rule.id)}>
                    <X size={15} />
                  </IconButton>
                </li>
              ) : (
                <li key={rule.id}>
                  <label className={`setup-rule${rule.checked ? " is-on" : ""}`}>
                    <input type="checkbox" className="setup-check" checked={rule.checked} onChange={(event) => change(rule.id, { checked: event.target.checked })} />
                    <span>{textOf(rule)}</span>
                  </label>
                </li>
              ),
            )}
          </ul>
          {rules.length < 30 && (
            <button type="button" className="setup-rule-add" onClick={addRule}>
              <Plus size={16} aria-hidden />
              {t("setup.profile.addRule")}
            </button>
          )}
        </fieldset>

        {action.error && <ErrorNote error={action.error} />}

        <div className="setup-foot">
          <p className="setup-hint">{t("setup.profile.later", { note: memoryText(memoryLang, "setup.memory.aboutMe") })}</p>
          <div className="setup-actions">
            <Button kind="ghost" busy={action.busy === "skip"} disabled={!!action.busy} onClick={skip}>
              {t("setup.profile.skip")}
            </Button>
            <Button kind="primary" type="submit" busy={action.busy === "save"} disabled={!!action.busy}>
              {t("setup.profile.continue")}
            </Button>
          </div>
        </div>
      </form>
    </>
  );
}

// ---- step 4: connect the assistants --------------------------------------------------

function ConnectStep({ status }: { status: Wizard }) {
  const t = useT();
  const action = useAction(status);
  const finish = () => action.run("finish", () => request("POST", "/api/setup/finish"), () => location.assign("/"));
  return (
    <>
      <StepHead n={4} title={t("setup.connect.title")} lede={t("setup.connect.lede")} />
      <div className="setup-picker">
        <ClientPicker mcpUrl={status.mcpUrl} />
      </div>
      {action.error && <ErrorNote error={action.error} />}
      <div className="setup-foot setup-foot-end">
        <Button kind="primary" className="setup-cta" busy={action.busy === "finish"} onClick={finish}>
          {t("setup.connect.finish")}
        </Button>
      </div>
    </>
  );
}
