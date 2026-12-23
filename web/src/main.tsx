import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource-variable/newsreader/opsz-italic.css";
import "./styles/tokens.css";
import "./styles/app.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app.tsx";
import { ErrorBoundary } from "./components/error-boundary.tsx";
import { Toasts } from "./components/toasts.tsx";
import { ready } from "./i18n/index.ts";

// A language other than Italian and English loads first, so the first screen is already in it.
void ready.then(() =>
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <ErrorBoundary of="app" className="center-page">
        <App />
      </ErrorBoundary>
      <Toasts />
    </StrictMode>,
  ),
);
