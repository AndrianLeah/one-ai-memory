/**
 * The interface's way to the server: the typed request, the cache the pages read through,
 * and changes that run one at a time.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createCache, keepFresh, keepSame } from "../web/src/api/cache.ts";
import { ApiError, addressOf, createClient, type GetRoute, type Send } from "../web/src/api/client.ts";
import { createRunner } from "../web/src/api/mutation.ts";

const settled = () => new Promise((resolve) => setTimeout(resolve));

describe("the request", () => {
  function client(answer: () => Response | Promise<Response>) {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const failures: ApiError[] = [];
    const { request } = createClient({
      fetch: async (url, init) => {
        calls.push({ url: String(url), init: init! });
        return answer();
      },
      lang: () => "it",
      offline: () => "no answer",
      unexplained: (status) => `error ${status}`,
      failed: (error) => failures.push(error),
    });
    return { request, calls, failures };
  }

  it("sends the route's method, its query and its body", async () => {
    const { request, calls } = client(() => Response.json({ hits: [], mode: "keyword" }));
    const found = await request("GET /api/search", { query: { q: "a&b è", meaning: 1, limit: undefined } });
    assert.deepEqual(found.hits, []);
    const url = new URL(calls[0]!.url, "http://localhost");
    assert.equal(url.pathname, "/api/search");
    assert.deepEqual([...url.searchParams], [["q", "a&b è"], ["meaning", "1"]], "what is not given is not sent");
    assert.equal(calls[0]!.init.method, "GET");
    assert.deepEqual(calls[0]!.init.headers, { "X-OAM-Lang": "it" });

    await request("POST /api/import", { body: { source: "ChatGPT", text: "x" } });
    assert.equal(calls[1]!.url, "/api/import");
    assert.equal(calls[1]!.init.body, '{"source":"ChatGPT","text":"x"}');
    assert.deepEqual(calls[1]!.init.headers, { "Content-Type": "application/json", "X-OAM-Lang": "it" });
  });

  it("gives the server's words for an error, and its own when there are none", async () => {
    const said = client(() => Response.json({ error: "The note changed.", conflict: true }, { status: 409 }));
    await assert.rejects(said.request("GET /api/today"), (error: ApiError) => {
      assert.equal(error.message, "The note changed.");
      assert.equal(error.conflict, true);
      return error.status === 409;
    });
    assert.equal(said.failures.length, 1, "whoever made the client hears of every failure");

    const silent = client(() => new Response("<h1>Bad gateway</h1>", { status: 502 }));
    await assert.rejects(silent.request("GET /api/today"), { message: "error 502" });
  });

  it("says that there was no answer, but lets a request that was called off go", async () => {
    const offline = client(() => Promise.reject(new TypeError("Failed to fetch")));
    await assert.rejects(offline.request("GET /api/today"), { name: "ApiError", status: 0, message: "no answer" });
    const stopped = client(() => Promise.reject(new DOMException("stop", "AbortError")));
    await assert.rejects(stopped.request("GET /api/today"), { name: "AbortError" });
    assert.equal(stopped.failures.length, 0);
  });
});

describe("the cache", () => {
  /** A cache over answers the test gives by hand, with a clock it moves. */
  function world() {
    let time = 0;
    const waiting: Array<{ key: string; answer: (data: unknown) => Promise<void>; fail: (error: Error) => Promise<void> }> = [];
    const load: Send = (key) =>
      new Promise((resolve, reject) => {
        waiting.push({
          key,
          answer: (data) => (resolve(data), settled() as Promise<void>),
          fail: (error) => (reject(error), settled() as Promise<void>),
        });
      });
    const cache = createCache({ load, now: () => time });
    return { cache, waiting, wait: (ms: number) => (time += ms), last: () => waiting.at(-1)! };
  }
  const KEY = "GET /api/today";

  it("asks once for what several components use, and tells them when it is there", async () => {
    const { cache, waiting, last } = world();
    let told = 0;
    const leave = cache.subscribe(() => told++);
    cache.ensure(KEY);
    cache.ensure(KEY);
    cache.refresh(KEY);
    assert.equal(waiting.length, 1);
    assert.deepEqual(cache.read(KEY), { data: undefined, error: undefined, loading: true });
    const before = cache.version();
    await last().answer({ day: 1 });
    assert.deepEqual(cache.read(KEY), { data: { day: 1 }, error: undefined, loading: false });
    assert.notEqual(cache.version(), before);
    cache.ensure(KEY);
    cache.refresh(KEY);
    assert.equal(waiting.length, 1, "a fresh answer is used again");
    const heard = told;
    leave();
    cache.invalidate();
    assert.equal(told, heard);
  });

  it("tries again what failed, once each time a page opens or gets the focus back", async () => {
    const { cache, waiting, last } = world();
    cache.refresh(KEY);
    await last().fail(new Error("offline"));
    assert.equal(cache.read(KEY).error?.message, "offline");
    cache.ensure(KEY);
    assert.equal(waiting.length, 1, "drawing the page again is not a reason to ask again");
    cache.refresh(KEY);
    assert.equal(waiting.length, 2);
    await last().answer("fine");
    assert.deepEqual(cache.read(KEY), { data: "fine", error: undefined, loading: false });
  });

  it("looks again at an answer older than half a minute", async () => {
    const { cache, waiting, wait, last } = world();
    cache.refresh(KEY);
    await last().answer(1);
    wait(29_000);
    cache.refresh(KEY);
    assert.equal(waiting.length, 1);
    wait(2_000);
    cache.refresh(KEY);
    assert.equal(waiting.length, 2);
    assert.equal(cache.read(KEY).data, 1, "the page keeps what it shows meanwhile");
  });

  it("keeps what the page shows when a later look gets no answer, and drops it when the server says it is gone", async () => {
    const { cache, waiting, wait, last } = world();
    cache.refresh(KEY);
    await last().answer("note");
    wait(31_000);
    cache.refresh(KEY);
    await last().fail(new ApiError(0, "offline", {}));
    assert.deepEqual(cache.read(KEY), { data: "note", error: undefined, loading: false });
    cache.refresh(KEY);
    assert.equal(waiting.length, 3, "and tries again the next time");
    await last().fail(new ApiError(404, "The note is gone.", {}));
    assert.equal(cache.read(KEY).data, undefined);
    assert.equal(cache.read(KEY).error?.message, "The note is gone.");
  });

  it("reloads what was marked as stale, by the start of its address", async () => {
    const { cache, waiting, last } = world();
    const note = addressOf("GET /api/file", { path: "a.md" });
    cache.ensure(note);
    await last().answer("a");
    cache.ensure(KEY);
    await last().answer("today");
    cache.invalidate("GET /api/file");
    cache.ensure(note);
    cache.ensure(KEY);
    assert.deepEqual(waiting.map((call) => call.key), [note, KEY, note]);
    // Marked again while the answer is on its way: that answer may already be old.
    cache.invalidate();
    await last().answer("a2");
    cache.ensure(note);
    assert.equal(waiting.length, 4);
  });

  it("does not let an answer asked for earlier replace one put there by hand", async () => {
    const { cache, last } = world();
    cache.ensure(KEY);
    const earlier = last();
    cache.set(KEY, "new");
    await earlier.answer("old");
    assert.deepEqual(cache.read(KEY), { data: "new", error: undefined, loading: false });
  });

  it("reloads on request, after an answer already on its way", async () => {
    const { cache, waiting, last } = world();
    cache.ensure(KEY);
    let reloaded = false;
    void cache.reload(KEY).then(() => (reloaded = true));
    assert.equal(waiting.length, 1);
    await last().answer("asked before the change");
    assert.equal(reloaded, false);
    assert.equal(waiting.length, 2);
    await last().answer("asked after it");
    assert.equal(reloaded, true);
    assert.equal(cache.read(KEY).data, "asked after it");
  });

  it("sends one reload after the answer on its way, however many ask meanwhile", async () => {
    const { cache, waiting, last } = world();
    cache.ensure(KEY);
    let done = 0;
    const reloads = [cache.reload(KEY), cache.reload(KEY), cache.reload(KEY)].map((reload) => reload.then(() => done++));
    await last().answer("asked before");
    assert.deepEqual([waiting.length, done], [2, 0]);
    // While that one is on its way, the same again.
    const later = [cache.reload(KEY), cache.reload(KEY)];
    await last().answer("asked after");
    await Promise.all(reloads);
    assert.deepEqual([waiting.length, done], [3, 3]);
    await last().answer("asked last");
    await Promise.all(later);
    assert.equal(waiting.length, 3);
    assert.equal(cache.read(KEY).data, "asked last");
  });

  it("looks again, when the window gets the focus back, only at what others can change", async () => {
    const asked = async (route: GetRoute) => {
      const { cache, waiting, wait, last } = world();
      const window = new EventTarget();
      const leave = keepFresh(cache, route, route, window);
      await last().answer(1);
      wait(31_000);
      window.dispatchEvent(new Event("focus"));
      const times = waiting.length;
      await last().answer(2);
      leave();
      wait(31_000);
      window.dispatchEvent(new Event("focus"));
      assert.equal(waiting.length, times, "nothing once the page is left");
      return times;
    };
    for (const route of ["GET /api/memory", "GET /api/file", "GET /api/history", "GET /api/links", "GET /api/proposals", "GET /api/activity", "GET /api/connections", "GET /api/today"] as const) {
      assert.equal(await asked(route), 2, route);
    }
    for (const route of ["GET /api/setup", "GET /api/session", "GET /api/version"] as const) assert.equal(await asked(route), 1, route);
  });

  it("still looks again at an old setup status, session or version when a page opens", async () => {
    const { cache, waiting, wait, last } = world();
    const window = new EventTarget();
    keepFresh(cache, "GET /api/session", "GET /api/session", window)();
    await last().answer(1);
    wait(31_000);
    keepFresh(cache, "GET /api/session", "GET /api/session", window)();
    assert.equal(waiting.length, 2);
  });

  it("keeps the objects of an answer that did not change, so what depends on them does not start again", async () => {
    const { cache, last } = world();
    cache.ensure(KEY);
    await last().answer({ list: [{ id: 1, folders: ["a"] }, { id: 2, folders: null }], at: "10:00" });
    const before = cache.read(KEY).data as { list: Array<{ folders: string[] | null }>; at: string };
    void cache.reload(KEY);
    await last().answer({ list: [{ id: 1, folders: ["a"] }, { id: 2, folders: null }], at: "10:00" });
    assert.equal(cache.read(KEY).data, before);
    void cache.reload(KEY);
    await last().answer({ list: [{ id: 1, folders: ["a"] }, { id: 2, folders: ["b"] }], at: "10:01" });
    const after = cache.read(KEY).data as typeof before;
    assert.deepEqual(after, { list: [{ id: 1, folders: ["a"] }, { id: 2, folders: ["b"] }], at: "10:01" });
    assert.equal(after.list[0], before.list[0]);

    assert.deepEqual(keepSame({ a: 1, b: 2 }, { a: 1 }), { a: 1 }, "a field that went away is gone");
    assert.deepEqual(keepSame([1, 2, 3], [1, 2]), [1, 2]);
    assert.deepEqual(keepSame({ 0: "a" }, ["a"]), ["a"]);
    assert.deepEqual(keepSame(null, { a: null }), { a: null });
  });

  it("asks for nothing more once the owner is signed out", async () => {
    const { cache, waiting } = world();
    cache.stop();
    cache.ensure(KEY);
    cache.refresh(KEY);
    void cache.reload(KEY);
    assert.equal(waiting.length, 0);
  });
});

describe("a change", () => {
  it("runs one at a time: a second press while the first is on its way does nothing", async () => {
    const log: string[] = [];
    let finish!: (value: string) => void;
    const events = { busy: (on: boolean) => log.push(`busy ${on}`), done: (result: string) => log.push(`done ${result}`), failed: () => log.push("failed") };
    const run = createRunner();
    const first = run(() => new Promise<string>((resolve) => (finish = resolve)), events);
    assert.equal(await run(() => Promise.reject(new Error("never asked")), events), false);
    finish("saved");
    assert.equal(await first, true);
    assert.deepEqual(log, ["busy true", "busy false", "done saved"]);
  });

  it("says what went wrong, and can be tried again", async () => {
    const log: string[] = [];
    const events = { busy: () => {}, done: () => log.push("done"), failed: (error: Error) => log.push(error.message) };
    const run = createRunner();
    assert.equal(await run(() => Promise.reject(new Error("offline")), events), false);
    assert.equal(await run(() => Promise.resolve(), events), true);
    assert.deepEqual(log, ["offline", "done"]);
  });

  it("is not done when the owner took it back", async () => {
    const log: string[] = [];
    const events = { busy: (on: boolean) => log.push(`busy ${on}`), done: () => log.push("done"), failed: () => log.push("failed") };
    assert.equal(await createRunner()(() => Promise.resolve(null), events), false);
    assert.deepEqual(log, ["busy true", "busy false"]);
  });
});
