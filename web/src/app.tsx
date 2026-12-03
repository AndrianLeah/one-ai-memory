/** The frame around every page: top bar, navigation, search, account. */

import { LogOut, Moon, Search, Sun } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { type ApiError, type MemoryIndex, request, type Session, useApi, whenSignedOut } from "./api.ts";
import squirrelSmall from "./assets/squirrel-small.svg";
import { SearchDialog } from "./components/search.tsx";
import { ErrorNote, IconButton, Kbd, Loading, Toasts } from "./components/ui.tsx";
import { ConnectionsPage } from "./pages/connections.tsx";
import { LoginPage } from "./pages/login.tsx";
import { MemoryPage } from "./pages/memory.tsx";
import { ProposalsPage } from "./pages/proposals.tsx";
import { SettingsPage } from "./pages/settings.tsx";
import { hrefOf, onLinkClick, type Route, useRoute } from "./router.ts";
import { setTheme, useTheme } from "./theme.ts";

export function App() {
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

const TITLES: Record<Route["page"], string> = {
  memory: "Memoria",
  proposals: "Proposte",
  connections: "Connessioni",
  settings: "Impostazioni",
};

function Shell({ session }: { session: Session }) {
  const route = useRoute();
  const index = useApi<MemoryIndex>("/api/memory");
  const [searchOpen, setSearchOpen] = useState(false);
  const { dark } = useTheme();
  const proposals = index.data?.proposals ?? 0;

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
    if (route.page !== "memory") document.title = `${TITLES[route.page]} · One AI Memory`;
  }, [route.page]);

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Vai al contenuto
      </a>
      <header className="topbar">
        <a href="/" className="brand" onClick={onLinkClick}>
          <img src={squirrelSmall} alt="" width={36} height={36} />
          <span>One AI Memory</span>
        </a>
        <nav className="nav-pill" aria-label="Sezioni">
          <NavItem route={{ page: "memory", path: null }} active={route.page === "memory"}>
            Memoria
          </NavItem>
          <NavItem route={{ page: "proposals" }} active={route.page === "proposals"}>
            Proposte
            {proposals > 0 && (
              <span className="count" aria-label={`${proposals} in attesa`}>
                {proposals}
              </span>
            )}
          </NavItem>
          <NavItem route={{ page: "connections" }} active={route.page === "connections"}>
            Connessioni
          </NavItem>
          <NavItem route={{ page: "settings" }} active={route.page === "settings"}>
            Impostazioni
          </NavItem>
        </nav>
        <div className="topbar-actions">
          <button type="button" className="search-trigger" onClick={() => setSearchOpen(true)}>
            <Search size={17} aria-hidden />
            <span className="search-trigger-label">Cerca nella memoria</span>
            <Kbd>{isMac ? "⌘ K" : "Ctrl K"}</Kbd>
          </button>
          <IconButton label={dark ? "Passa al tema chiaro" : "Passa al tema scuro"} onClick={() => setTheme(dark ? "light" : "dark")}>
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </IconButton>
          <AccountMenu session={session} />
        </div>
      </header>
      <main id="main" className="page">
        {route.page === "memory" && <MemoryPage path={route.path} index={index} />}
        {route.page === "proposals" && <ProposalsPage />}
        {route.page === "connections" && <ConnectionsPage />}
        {route.page === "settings" && <SettingsPage />}
      </main>
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
      <Toasts />
    </div>
  );
}

function NavItem({ route, active, children }: { route: Route; active: boolean; children: ReactNode }) {
  return (
    <a href={hrefOf(route)} onClick={onLinkClick} className={active ? "active" : ""} aria-current={active ? "page" : undefined}>
      {children}
    </a>
  );
}

function AccountMenu({ session }: { session: Session }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !root.current?.contains(event.target as Node)) setOpen(false);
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
      <button type="button" className="avatar" aria-haspopup="menu" aria-expanded={open} aria-label={`Account ${session.login}`} onClick={() => setOpen(!open)}>
        {session.login.slice(0, 1).toUpperCase()}
      </button>
      {open && (
        <div className="menu" role="menu">
          <p className="menu-caption">
            Accesso come <strong>{session.login}</strong>
          </p>
          <button type="button" role="menuitem" onClick={logout}>
            <LogOut size={16} aria-hidden /> Esci
          </button>
        </div>
      )}
    </div>
  );
}
