/** The frame around every page: top bar, navigation, search, account, the notices about new versions. */

import { LogOut, Moon, Search, Settings2, Sun } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { type ApiError, type MemoryIndex, request, type Session, type SetupStatus, useApi, whenSignedOut } from "./api.ts";
import { type MessageKey, tn, useLang, useT } from "./i18n/index.ts";
import squirrelSmall from "./assets/squirrel-small.webp";
import { SearchDialog } from "./components/search.tsx";
import { ErrorNote, IconButton, Kbd, Loading, Toasts, withNodes } from "./components/ui.tsx";
import { SecurityBanner, updateAvailable, useInstallationReturn, useUpdatedToast } from "./components/updates.tsx";
import { ActivityPage } from "./pages/activity.tsx";
import { ConnectPage } from "./pages/connect.tsx";
import { ConnectionsPage } from "./pages/connections.tsx";
import { LoginPage } from "./pages/login.tsx";
import { MemoryPage } from "./pages/memory.tsx";
import { ProposalsPage } from "./pages/proposals.tsx";
import { SettingsPage } from "./pages/settings.tsx";
import { SetupPage } from "./pages/setup.tsx";
import { hrefOf, onLinkClick, type Route, useRoute } from "./router.ts";
import { changeTheme, useTheme } from "./theme.ts";
import { useProgress, useVersion } from "./version.ts";

/*
 * No remount on a language change: every component re-renders through useT(),
 * and remounting would lose what the owner typed in the wizard or reset the
 * signed-out state (showing a stale app instead of the sign-in page).
 */
export function App() {
  const setup = useApi<SetupStatus>("/api/setup");
  if (!setup.data) {
    // Without the status, the wizard or the app could both be wrong: say so and offer to retry.
    return <div className="center-page">{setup.error ? <ErrorNote error={setup.error} onRetry={setup.reload} /> : <Loading />}</div>;
  }
  // A fresh installation: the wizard until the memory is ready.
  if (setup.data.mode === "wizard" && setup.data.step !== "done") {
    return <SetupPage status={setup.data} reload={setup.reload} />;
  }
  return <SignedInApp />;
}

function SignedInApp() {
  const session = useApi<Session>("/api/session");
  const [signedOut, setSignedOut] = useState(false);
  useEffect(() => whenSignedOut(() => setSignedOut(true)), []);

  if (signedOut || (session.error as ApiError | undefined)?.status === 401) return <LoginPage />;
  if (session.data) return <Shell session={session.data} />;
  if (session.error) {
    return (
      <div className="center-page">
        <ErrorNote error={session.error} onRetry={session.reload} />
      </div>
    );
  }
  return (
    <div className="center-page">
      <Loading />
    </div>
  );
}

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

const TITLES: Record<Route["page"], MessageKey> = {
  memory: "app.title.memory",
  proposals: "app.title.proposals",
  activity: "app.title.activity",
  connections: "app.title.connections",
  connect: "app.title.connect",
  settings: "app.title.settings",
};

function Shell({ session }: { session: Session }) {
  const t = useT();
  const lang = useLang();
  const route = useRoute();
  const index = useApi<MemoryIndex>("/api/memory");
  const [searchOpen, setSearchOpen] = useState(false);
  const { dark } = useTheme();
  const proposals = index.data?.proposals ?? 0;
  // Asked when the owner opens the interface: the server looks for new versions at most twice a day.
  const version = useVersion();
  const progress = useProgress(version.data);
  const newVersion = updateAvailable(version.data, progress);
  useUpdatedToast(version.data);
  useInstallationReturn();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (route.page !== "memory") document.title = `${t(TITLES[route.page])} · One AI Memory`;
  }, [route.page, lang, t]);

  // After moving to another page, focus goes to its title (or the page itself while it loads):
  // a screen reader then reads where it landed, instead of staying on the link that was pressed.
  const routeKey = route.page === "memory" ? `memory:${route.path ?? ""}` : route.page;
  const arrived = useRef(false);
  useEffect(() => {
    if (!arrived.current) {
      arrived.current = true;
      return;
    }
    const main = document.getElementById("main");
    if (!main) return;
    const from = document.activeElement; // the link or result that was pressed
    const untouched = () => [main, document.body, from].includes(document.activeElement);
    const focus = (target: HTMLElement) => {
      if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    };
    // The title may come with the page's data: focus the page now, then its title when it shows up,
    // unless the owner has moved on meanwhile.
    const toTitle = () => {
      const title = main.querySelector<HTMLElement>("h1");
      if (!title) return false;
      if (untouched()) focus(title);
      return true;
    };
    const frame = requestAnimationFrame(() => {
      if (!toTitle() && untouched()) focus(main);
    });
    const watch = new MutationObserver(() => toTitle() && watch.disconnect());
    watch.observe(main, { childList: true, subtree: true });
    const stop = setTimeout(() => watch.disconnect(), 5000);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      clearTimeout(stop);
    };
  }, [routeKey]);

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        {t("app.skipLink")}
      </a>
      <header className="topbar">
        <a href="/" className="brand" onClick={onLinkClick}>
          <img src={squirrelSmall} alt="" width={36} height={36} />
          <span>One AI Memory</span>
        </a>
        <nav className="nav-pill" aria-label={t("app.nav.label")}>
          <NavItem route={{ page: "memory", path: null }} active={route.page === "memory"}>
            {t("app.title.memory")}
          </NavItem>
          <NavItem route={{ page: "proposals" }} active={route.page === "proposals"}>
            {t("app.title.proposals")}
            {proposals > 0 && (
              <>
                <span className="count" aria-hidden>
                  {proposals}
                </span>
                <span className="sr-only"> {tn("app.nav.waiting", proposals)}</span>
              </>
            )}
          </NavItem>
          <NavItem route={{ page: "activity" }} active={route.page === "activity"}>
            {t("app.title.activity")}
          </NavItem>
          <NavItem route={{ page: "connections" }} active={route.page === "connections" || route.page === "connect"}>
            {t("app.title.connections")}
          </NavItem>
          <NavItem route={{ page: "settings" }} active={route.page === "settings"} className="nav-settings">
            {t("app.title.settings")}
            {newVersion && (
              <>
                <span className={`nav-dot${version.data?.security ? " nav-dot-security" : ""}`} aria-hidden />
                <span className="sr-only"> {t("app.nav.updateAvailable")}</span>
              </>
            )}
          </NavItem>
        </nav>
        <div className="topbar-actions">
          <button
            type="button"
            className="search-trigger"
            aria-label={t("app.search.title")}
            aria-keyshortcuts="Control+K Meta+K"
            onClick={() => setSearchOpen(true)}
          >
            <Search size={17} aria-hidden />
            <span className="search-trigger-label">{t("app.search.title")}</span>
            <Kbd>{isMac ? "⌘ K" : "Ctrl K"}</Kbd>
          </button>
          <IconButton label={dark ? t("app.theme.toLight") : t("app.theme.toDark")} onClick={(event) => changeTheme(dark ? "light" : "dark", event.currentTarget)}>
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </IconButton>
          {/* On phones Settings leaves the scrolling row (it fell off the screen) for this button. */}
          <a
            href={hrefOf({ page: "settings" })}
            onClick={onLinkClick}
            className="icon-btn settings-trigger"
            aria-current={route.page === "settings" ? "page" : undefined}
            title={t("app.title.settings")}
          >
            <Settings2 size={18} aria-hidden />
            <span className="sr-only">
              {t("app.title.settings")}
              {newVersion && ` (${t("app.nav.updateAvailable")})`}
            </span>
            {newVersion && <span className={`nav-dot${version.data?.security ? " nav-dot-security" : ""}`} aria-hidden />}
          </a>
          <AccountMenu session={session} />
        </div>
      </header>
      <main id="main" className="page">
        <SecurityBanner status={version.data} />
        {route.page === "memory" && <MemoryPage path={route.path} index={index} />}
        {route.page === "proposals" && <ProposalsPage />}
        {route.page === "activity" && <ActivityPage />}
        {route.page === "connections" && <ConnectionsPage />}
        {route.page === "connect" && <ConnectPage />}
        {route.page === "settings" && <SettingsPage />}
      </main>
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
      <Toasts />
    </div>
  );
}

function NavItem({ route, active, className = "", children }: { route: Route; active: boolean; className?: string; children: ReactNode }) {
  return (
    <a href={hrefOf(route)} onClick={onLinkClick} className={`${active ? "active" : ""} ${className}`.trim()} aria-current={active ? "page" : undefined}>
      {children}
    </a>
  );
}

function AccountMenu({ session }: { session: Session }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        setOpen(false);
        button.current?.focus(); // the panel's button goes away with it: keep the focus here
      } else if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const logout = async () => {
    await request("POST", "/api/logout").catch(() => undefined);
    location.assign("/");
  };

  return (
    <div className="account" ref={root}>
      {/* A disclosure, not an ARIA menu: one caption and one button need no arrow keys. */}
      <button
        ref={button}
        type="button"
        className="avatar"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={t("app.account.label", { login: session.login })}
        onClick={() => setOpen(!open)}
      >
        {session.login.slice(0, 1).toUpperCase()}
      </button>
      {open && (
        <div className="menu" id={panelId}>
          <p className="menu-caption">{withNodes(t("app.account.signedInAs"), { login: <strong>{session.login}</strong> })}</p>
          <button type="button" onClick={logout}>
            <LogOut size={16} aria-hidden /> {t("app.account.signOut")}
          </button>
        </div>
      )}
    </div>
  );
}
