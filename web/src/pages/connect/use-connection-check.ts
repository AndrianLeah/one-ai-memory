/** Watches the connections while a guide is open, to say by itself when its app is connected. */

import { useEffect, useRef, useState } from "react";
import { type Connection, invalidate, request } from "../../api/index.ts";
import type { Check, Client } from "../../clients.ts";
import { type Before, connectedOne, lastCalls, nextLook } from "./connected.ts";

export type CheckStatus = { state: "waiting" } | { state: "connected"; connection: Connection } | { state: "stopped" };

/** Looks only while the page is visible. A token check waits for its token before it starts asking. */
export function useConnectionCheck(client: Client, kind: Check, tokenId: string | null): [CheckStatus, () => void] {
  const [status, setStatus] = useState<CheckStatus>({ state: "waiting" });
  const [round, setRound] = useState(0);
  const before = useRef<Before | null>(null);
  const armed = kind !== "token" || tokenId !== null;

  // What was there when the guide opened, so an older connection isn't taken for the new one.
  useEffect(() => {
    let gone = false;
    request("GET /api/connections")
      .then((data) => {
        if (!gone) before.current ??= lastCalls(data.connections);
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, []);

  useEffect(() => {
    if (!armed) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const started = Date.now();
    const look = async () => {
      if (nextLook(Date.now() - started) === null) return setStatus({ state: "stopped" });
      if (document.visibilityState === "visible") {
        try {
          const { connections } = await request("GET /api/connections");
          if (stopped) return;
          before.current ??= lastCalls(connections);
          const connection = connectedOne(client, kind, connections, before.current, tokenId);
          if (connection) {
            setStatus({ state: "connected", connection });
            invalidate("GET /api/connections");
            return;
          }
        } catch {
          // A failed look is tried again at the next one.
        }
      }
      if (!stopped) timer = setTimeout(look, nextLook(Date.now() - started) ?? 0);
    };
    setStatus({ state: "waiting" });
    timer = setTimeout(look, nextLook(0) ?? 0);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [armed, client, kind, tokenId, round]);

  return [status, () => setRound((n) => n + 1)];
}
