/**
 * The interface's real components in Node, for the tests that draw one: through Vite, as in the build, in
 * English. Node has no page, so effects don't run and state stays as it was first drawn; but what was drawn
 * keeps its handlers, and a test can press a control and see what is asked of the server.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

type Props = Record<string, any>;

export interface Asked {
  route: string;
  body: any;
}

export interface Interface {
  /** A module of web/src/, by its path there. */
  load: <T>(path: string) => Promise<T>;
  draw: (element: ReactNode) => { html: string; props: (wanted: Props) => Props };
  /** What was asked of the server since the last time, and its answers from now on. */
  asked: () => Asked[];
  answer: (answers: (asked: Asked) => unknown) => void;
  close: () => Promise<void>;
}

/** An answer that is an error: `answer(() => refused(400, "Invalid path"))`. */
export const refused = (status: number, error: string, more: object = {}): Response => Response.json({ error, ...more }, { status });

export const settled = () => new Promise((resolve) => setTimeout(resolve));

export async function openInterface(address = "https://memory.example/"): Promise<Interface> {
  const stubbed: Array<[string, PropertyDescriptor | undefined]> = [];
  const stub = (name: string, value: unknown) => {
    stubbed.push([name, Object.getOwnPropertyDescriptor(globalThis, name)]);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  };
  stub("location", new URL(address));
  stub("window", Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false, addEventListener: () => undefined }) }));
  stub("document", { cookie: "", documentElement: { lang: "en", dataset: {} } });
  stub("localStorage", { getItem: () => null, setItem: () => undefined });
  // English, whatever this computer speaks.
  stub("navigator", { language: "en", languages: ["en"], platform: "" });
  let requests: Asked[] = [];
  let answers: (asked: Asked) => unknown = () => ({});
  stub("fetch", async (url: string, init: RequestInit) => {
    const asked = { route: `${init.method} ${url}`, body: init.body === undefined ? undefined : JSON.parse(String(init.body)) };
    requests.push(asked);
    const answer = await answers(asked);
    return answer instanceof Response ? answer : Response.json(answer);
  });

  // Every element made while drawing, before React turns it into text: that is where the handlers are.
  let drawn: Props[] = [];
  const runtime = createRequire(import.meta.url)("react/jsx-dev-runtime") as { jsxDEV: (type: unknown, props: Props, ...rest: unknown[]) => unknown };
  const { jsxDEV } = runtime;
  runtime.jsxDEV = (type, props, ...rest) => {
    drawn.push(typeof type === "string" ? { ...props, tag: type } : { ...props, component: type });
    return jsxDEV(type, props, ...rest);
  };

  const { createServer } = await import("vite");
  // A cache of its own: the test files run side by side, and two that prepare the same one stop each other.
  const cacheDir = mkdtempSync(join(tmpdir(), "oam-interface-"));
  const server = await createServer({
    configFile: fileURLToPath(new URL("../vite.config.ts", import.meta.url)),
    cacheDir,
    // No file is watched: one saved while a test runs would start its module again. (Vite drops `watch: null` when it merges the config.)
    server: { middlewareMode: true, hmr: false, ws: false, watch: { ignored: ["**"] } },
    optimizeDeps: { noDiscovery: true },
    appType: "custom",
    logLevel: "error",
  });
  const load = <T>(path: string) => server.ssrLoadModule(`/src/${path}`) as Promise<T>;
  await (await load<{ ready: Promise<void> }>("i18n/index.ts")).ready;

  return {
    load,
    draw(element) {
      drawn = [];
      const html = renderToStaticMarkup(element);
      const made = drawn;
      return {
        html,
        props(wanted) {
          const found = made.find((props) => Object.entries(wanted).every(([name, value]) => props[name] === value));
          if (!found) throw new Error(`nothing drawn has ${JSON.stringify(wanted)}`);
          return found;
        },
      };
    },
    asked() {
      const since = requests;
      requests = [];
      return since;
    },
    answer(next) {
      answers = next;
    },
    async close() {
      await server.close();
      rmSync(cacheDir, { recursive: true, force: true });
      runtime.jsxDEV = jsxDEV;
      for (const [name, before] of stubbed) {
        if (before) Object.defineProperty(globalThis, name, before);
        else Reflect.deleteProperty(globalThis, name);
      }
    },
  };
}
