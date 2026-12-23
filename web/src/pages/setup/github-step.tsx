/** Step 1: create the GitHub App, then sign in with it. */

import { ArrowUpRight } from "lucide-react";
import { type FormEvent, useRef } from "react";
import { ApiError, request, type Resource, type SetupStatus } from "../../api/index.ts";
import { Button, ErrorNote, NewTabLink, withNodes } from "../../components/ui.tsx";
import { useLang, useT } from "../../i18n/index.ts";
import { type WrongAccount, wrongAppUrl } from "./notice.ts";
import { Alert, Footnote, InfoBox, StepHead } from "./pieces.tsx";
import type { Wizard } from "./steps.ts";
import { leaving, useStepAction } from "./use-step-action.ts";

export function GithubStep({ status, reload, wrongAccount }: { status: Wizard; reload: Resource<SetupStatus>["reload"]; wrongAccount: WrongAccount | null }) {
  const t = useT();
  const lang = useLang();
  const owner = useStepAction();
  const create = useStepAction();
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
    void create.run("create", async () => {
      try {
        const prepared = await request("POST /api/setup/github", { body: { lang } });
        if (manifestRef.current) manifestRef.current.value = prepared.manifest;
        form.action = prepared.action;
      } catch (caught) {
        // The app is there already (created from another tab, say): the status says what comes next.
        if (caught instanceof ApiError && caught.status === 409 && caught.data.code === "app_exists") return reload();
        throw caught;
      }
      form.submit();
      await leaving();
    });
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
          <Button kind="secondary" busy={owner.busy === "owner"} onClick={() => owner.run("owner", reload)}>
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

export function SigninStep({ status }: { status: Wizard }) {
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
