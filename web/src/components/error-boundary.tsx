/** What a page shows when drawing it fails: a message and a way out, instead of an empty window. */

import { Component, type ReactNode } from "react";
import { useT } from "../i18n/index.ts";
import { ErrorNote } from "./ui.tsx";

interface Props {
  /** What the children show (the page's address): once it changes, they are tried again. */
  of: string;
  /** For the box around the message. */
  className?: string;
  children: ReactNode;
}

export class ErrorBoundary extends Component<Props, { failed: string | null }> {
  override state = { failed: null };

  static getDerivedStateFromError() {
    return { failed: "" };
  }

  static getDerivedStateFromProps(props: Props, state: { failed: string | null }) {
    if (state.failed === "") return { failed: props.of };
    return state.failed !== null && state.failed !== props.of ? { failed: null } : null;
  }

  override render() {
    if (this.state.failed === null) return this.props.children;
    return (
      <div className={this.props.className}>
        <Broken />
      </div>
    );
  }
}

function Broken() {
  const t = useT();
  return <ErrorNote error={new Error(t("app.ui.broken"))} onRetry={() => location.reload()} retry={t("app.ui.reload")} />;
}
