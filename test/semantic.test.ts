import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { searchWasm } from "../scripts/search-wasm.mjs";
import type { Semantic } from "../src/semantic/engine.ts";
import { passagesOf } from "../src/semantic/passages.ts";
import { QUIET_MS, refreshAfter, refreshIndex } from "../src/semantic/refresh.ts";
import { combine, searchMemory } from "../src/semantic/search.ts";
import { decodeIndex, deleteIndex, encodeIndex, failedSince, loadIndex, loadState } from "../src/semantic/stored-index.ts";
import { DIMS, quantize, workersAiEmbed } from "../src/semantic/vectors.ts";
import type { Snapshot } from "../src/store.ts";
import { FakeKV, fakeEmbedder, searchEngine } from "./helpers.ts";

const wasmBytes = readFileSync(new URL("../src/search.wasm", import.meta.url));
const engine = () => searchEngine(wasmBytes);

function snapshot(commit: string, files: Record<string, string>): Snapshot {
  return { commit, unread: [], files: Object.fromEntries(Object.entries(files).map(([path, content]) => [path, { content, version: `${path}@${content.length}:${content.slice(-8)}` }])) };
}

/** Whether search still answers from an older index than this snapshot. */
async function isBehind(kv: FakeKV, memory: Snapshot): Promise<boolean> {
  const state = await loadState(kv);
  return !state?.complete || state.commit !== memory.commit;
}

function setup() {
  const kv = new FakeKV();
  const fake = fakeEmbedder();
  const semantic: Semantic = { engine: engine(), embed: fake.embed, kv };
  return { kv, fake, semantic };
}

const NOTES = {
  "context.md": "# About me\n\nLives in Turin. Speaks Italian and English.\n\n## Global rules\n\n- Answer in English.\n- Be concise.\n",
  "projects/string-tuner.md":
    "# String Tuner\n\nA tuner for guitar and bass, accurate to the cent.\n\n## Status\n\nPitch detection works on desktop; the microphone latency on Android is not calibrated yet.\n",
  "projects/plant-care.md": "# Plant Care\n\nReminders to water houseplants, with photos.\n\n## Status\n\nPaused until January.\n",
  // Short, because the fake embedder scores long passages lower than bge-m3 does.
  "notes/garage.md": "# Garage\n\nCar tyres, brakes.\n",
};

describe("the search module", () => {
  it("is the generator's exact bytes, and computes what plain JavaScript computes", () => {
    assert.deepEqual(new Uint8Array(wasmBytes), searchWasm());
    const e = engine();
    e.memory.grow(1);
    const n = 40;
    const dims = 64;
    const words = dims / 32;
    const q = 0, bits = 1024, vectors = 4096, idx = 16384, out = 20000;
    const mem = new DataView(e.memory.buffer);
    const bytes = new Int8Array(e.memory.buffer);
    for (let i = 0; i < 64; i++) bytes[q + i] = ((i * 13) % 200) - 100;
    for (let i = 0; i < n * words * 4; i++) bytes[bits + i] = (i * 151) % 256;
    for (let i = 0; i < n * dims; i++) bytes[vectors + i] = ((i * 37) % 251) - 125;
    e.hamming(n, words, q, bits, out);
    const q32 = new Uint32Array(e.memory.buffer, q, words);
    const b32 = new Uint32Array(e.memory.buffer, bits, n * words);
    const popcount = (v: number) => v.toString(2).replace(/0/g, "").length;
    for (let i = 0; i < n; i++) {
      let expected = 0;
      for (let w = 0; w < words; w++) expected += popcount((q32[w]! ^ b32[i * words + w]!) >>> 0);
      assert.equal(mem.getInt32(out + 4 * i, true), expected, `hamming ${i}`);
    }
    const chosen = [3, 0, 39, 17];
    chosen.forEach((v, j) => mem.setInt32(idx + 4 * j, v, true));
    e.dots(chosen.length, dims, q, idx, vectors, out);
    chosen.forEach((i, j) => {
      let expected = 0;
      for (let k = 0; k < dims; k++) expected += bytes[q + k]! * bytes[vectors + i * dims + k]!;
      assert.equal(mem.getInt32(out + 4 * j, true), expected, `dots ${j}`);
    });
  });
});

describe("passages", () => {
  it("cuts a note into its introduction and sections, under its title", () => {
    const passages = passagesOf("projects/string-tuner.md", NOTES["projects/string-tuner.md"]);
    assert.deepEqual(
      passages.map((p) => [p.line, p.heading, p.text.split("\n")[0]]),
      [
        [2, "", "String Tuner"],
        [4, "Status", "String Tuner › Status"],
      ],
    );
    assert.match(passages[1]!.text, /microphone latency/);
  });

  it("takes lessons one by one, skips headings in code and empty sections, and splits long sections", () => {
    const lessons = "# Lessons\n\n### 2026-12-01 · npm.cmd\n\nRun npm.cmd in PowerShell.\n\n### Empty\n\n### Code\n\n```sh\n# not a heading\necho hi\n```\n";
    assert.deepEqual(
      passagesOf("lessons.md", lessons).map((p) => p.heading),
      ["2026-12-01 · npm.cmd", "Code"],
    );
    const long = `# Long\n\n## Part\n\n${Array.from({ length: 30 }, (_, i) => `Paragraph ${i} ${"word ".repeat(30)}`).join("\n\n")}\n`;
    const parts = passagesOf("long.md", long);
    assert.ok(parts.length > 1);
    assert.ok(parts.every((p) => p.text.length <= 800 + "Long › Part\n".length));
    assert.equal(parts[0]!.line, 2);
  });

  it("gives the rules of a long section passages of their own, keeping each rule whole", () => {
    const rule = (n: number) => `- Rule ${n}: ${"say what to do and why ".repeat(15).trim()}.\n  When: always.`;
    const context = `# About me\n\n## Global rules\n\n${[1, 2, 3, 4, 5].map(rule).join("\n")}\n`;
    const passages = passagesOf("context.md", context);
    assert.ok(passages.length >= 3, `${passages.length} passages`);
    for (const p of passages) assert.match(p.text, /^About me › Global rules\n- Rule \d/);
    // A rule's continuation line stays with it.
    assert.ok(passages.every((p) => (p.text.match(/- Rule \d/g) ?? []).length === (p.text.match(/When: always\./g) ?? []).length));
  });
});

describe("passages of long texts", () => {
  it("keeps every row of a long table and all of a long paragraph", () => {
    const rows = Array.from({ length: 40 }, (_, i) => `| tool-${i} | ${"what it is for ".repeat(3)}|`);
    const passages = passagesOf("tools.md", `# Tools\n\n## List\n\n| Name | Use |\n|---|---|\n${rows.join("\n")}\n`);
    const all = passages.map((p) => p.text).join("\n");
    for (let i = 0; i < 40; i++) assert.ok(all.includes(`tool-${i} `), `row ${i}`);
    assert.ok(passages.every((p) => p.text.length <= 800 + "Tools › List\n".length));
    assert.ok(passages.at(-1)!.line > 30, "each passage says where it starts");
    const words = Array.from({ length: 400 }, (_, i) => `word${i}`);
    const cut = passagesOf("long.md", `# Long\n\n${words.join(" ")}\n`).map((p) => p.text.split("\n")[1]);
    assert.equal(cut.join(" "), words.join(" "), "cut between words, with nothing lost");
  });

  it("takes a short rule in Chinese", () => {
    assert.equal(passagesOf("context.md", "# 我\n\n## 规则\n\n- 用中文回答\n").length, 1);
  });
});

describe("vectors", () => {
  it("keep the cosine similarity through int8 and one scale", () => {
    const a = Array.from({ length: DIMS }, (_, i) => Math.sin(i * 0.37) + 0.2);
    const b = Array.from({ length: DIMS }, (_, i) => Math.sin(i * 0.37 + 0.9) + 0.1);
    const cos = a.reduce((s, x, i) => s + x * b[i]!, 0) / (Math.hypot(...a) * Math.hypot(...b));
    const qa = quantize(a);
    const qb = quantize(b);
    let dot = 0;
    for (let k = 0; k < DIMS; k++) dot += qa.q[k]! * qb.q[k]!;
    assert.ok(Math.abs(dot * qa.scale * qb.scale - cos) < 0.01, `${dot * qa.scale * qb.scale} vs ${cos}`);
    assert.equal(qa.bits.length, DIMS / 32);
    assert.equal((qa.bits[0]! & 1) === 1, a[0]! > 0);
  });
});

describe("the index", () => {
  it("fills in steps, then follows edits by embedding only what changed", async () => {
    const { kv, fake, semantic } = setup();
    const first = snapshot("c1", NOTES);
    assert.equal(await isBehind(kv, first), true);
    const step1 = await refreshIndex(semantic, first, 3);
    assert.deepEqual([step1.complete, step1.passages], [false, 3]);
    const step2 = await refreshIndex(semantic, first, 64);
    assert.equal(step2.complete, true);
    assert.equal(await isBehind(kv, first), false);
    const total = step2.passages;
    assert.equal(fake.calls.flat().length, total); // nothing embedded twice

    // An edit to one section: only that passage is embedded again; a deleted note leaves.
    const { "notes/garage.md": _gone, ...rest } = NOTES;
    const edited = snapshot("c2", { ...rest, "projects/plant-care.md": NOTES["projects/plant-care.md"].replace("January", "March") });
    fake.calls.length = 0;
    const step3 = await refreshIndex(semantic, edited, 64);
    assert.deepEqual(fake.calls.flat().map((t) => t.split("\n")[0]), ["Plant Care › Status"]);
    assert.equal(step3.passages, total - 1);
    const index = await loadIndex(kv);
    assert.ok(index && !index.header.passages.some(([path]) => path === "notes/garage.md"));
    assert.equal(index!.header.commit, "c2");
    // Nothing to do when the index is current.
    fake.calls.length = 0;
    await refreshIndex(semantic, edited, 64);
    assert.equal(fake.calls.length, 0);
  });

  it("rebuilds an index whose notes were cut by an older version of the code", async () => {
    const { kv, fake, semantic } = setup();
    const notes = snapshot("c1", NOTES);
    await refreshIndex(semantic, notes, 64);
    const total = fake.calls.flat().length;
    // As an earlier version left it: same commit, complete, but cut the old way.
    const old = (await loadIndex(kv))!;
    old.header.passagesVersion = 1;
    kv.binary.set("semantic-index:v1", encodeIndex(old));
    const state = JSON.parse(kv.data.get("semantic-index:v1:state")!);
    kv.data.set("semantic-index:v1:state", JSON.stringify({ ...state, passagesVersion: 1 }));
    assert.equal(await isBehind(kv, notes), true);
    assert.equal(await loadIndex(kv), null);
    fake.calls.length = 0;
    const rebuilt = await refreshIndex(semantic, notes, 64);
    assert.deepEqual([rebuilt.complete, fake.calls.flat().length], [true, total]);
    assert.equal(await isBehind(kv, notes), false);
  });

  it("round-trips through its binary format, and refuses anything else", async () => {
    const { kv, semantic } = setup();
    await refreshIndex(semantic, snapshot("c1", NOTES), 64);
    const index = (await loadIndex(kv))!;
    const again = decodeIndex(encodeIndex(index))!;
    assert.deepEqual(again.header, index.header);
    assert.deepEqual([...again.vectors.subarray(0, 50)], [...index.vectors.subarray(0, 50)]);
    assert.equal(decodeIndex(new ArrayBuffer(16)), null);
    await deleteIndex(kv);
    assert.equal(await loadIndex(kv), null);
  });

  it("remembers a Workers AI failure for an hour, and search answers by keyword meanwhile", async () => {
    const { kv, semantic } = setup();
    const broken: Semantic = { ...semantic, embed: async () => Promise.reject(new Error("4006: daily free allocation used up")) };
    await assert.rejects(refreshIndex(broken, snapshot("c1", NOTES), 64), /4006/);
    assert.ok(await failedSince(kv));
    assert.equal(kv.ttls.get("semantic-index:v1:failed"), 3600);
    const result = await searchMemory(semantic, snapshot("c1", NOTES).files, "tuner", { limit: 5 });
    assert.equal(result.mode, "keyword");
    assert.equal(result.hits[0]?.path, "projects/string-tuner.md");
  });
});

describe("an interrupted step", () => {
  it("writes the index's state again when only that was lost", async () => {
    const { kv, semantic } = setup();
    const put = kv.put.bind(kv);
    let fail = true;
    kv.put = async (key: string, ...rest) => {
      if (fail && key.includes("state")) {
        fail = false;
        throw new Error("KV PUT failed: 429 Too Many Requests");
      }
      return put(key, ...rest);
    };
    const memory = snapshot("c1", NOTES);
    await assert.rejects(refreshIndex(semantic, memory, 50));
    assert.equal(await loadState(kv), null);
    await refreshIndex(semantic, memory, 50);
    assert.equal((await loadState(kv))?.commit, "c1");
  });
});

describe("following the memory", () => {
  const T0 = Date.parse("2026-12-08T10:00:00Z");
  /** One request's step: its snapshot, saved `savedAt` seconds after T0, read `now` seconds after T0. */
  const follow = (semantic: Semantic, commit: string, files: Record<string, string>, savedAt: number, now: number) =>
    refreshAfter(semantic, async () => ({ ...snapshot(commit, files), at: new Date(T0 + savedAt * 1000).toISOString() }), T0 + now * 1000);
  const garage = (n: number) => ({ ...NOTES, "notes/garage.md": `# Garage\n\nCar tyres and brakes, check ${n}.\n` });

  it("waits until the memory has been quiet for two minutes, so a burst of saves costs one step", async () => {
    assert.equal(QUIET_MS, 120_000);
    const { kv, semantic } = setup();
    // No index yet: the first step runs at once.
    await follow(semantic, "c1", NOTES, 0, 0);
    assert.equal((await loadState(kv))?.commit, "c1");

    // Three saves seconds apart, and requests in between: no step, no write.
    const puts = kv.puts;
    await follow(semantic, "c2", garage(2), 10, 10);
    await follow(semantic, "c3", garage(3), 15, 16);
    await follow(semantic, "c4", garage(4), 20, 20);
    await follow(semantic, "c4", garage(4), 20, 20 + 119);
    assert.equal(kv.puts, puts);
    assert.equal(await isBehind(kv, snapshot("c4", garage(4))), true);

    // The first request two minutes after the last save brings it up to date: one step, two writes.
    await follow(semantic, "c4", garage(4), 20, 20 + 120);
    assert.equal(kv.puts, puts + 2);
    assert.equal(await isBehind(kv, snapshot("c4", garage(4))), false);
    await follow(semantic, "c4", garage(4), 20, 20 + 600);
    assert.equal(kv.puts, puts + 2);
  });

  it("keeps filling without waiting, and doesn't wait for a snapshot that has no date", async () => {
    const { kv, semantic } = setup();
    await refreshIndex(semantic, snapshot("c1", NOTES), 3);
    assert.equal((await loadState(kv))?.complete, false);
    // Same commit, still filling: the next step runs at once, however recent the save.
    await follow(semantic, "c1", NOTES, 0, 1);
    assert.equal((await loadState(kv))?.complete, true);
    // Cached by an earlier version, a snapshot carries no date: it counts as quiet.
    await refreshAfter(semantic, async () => snapshot("c2", garage(2)), T0);
    assert.equal(await isBehind(kv, snapshot("c2", garage(2))), false);
  });
});

describe("search by meaning", () => {
  async function ready() {
    const s = setup();
    await refreshIndex(s.semantic, snapshot("c1", NOTES), 64);
    /** Searches the notes as they are now: `changed` holds the ones saved after the index's last step. */
    const search = (query: string, options: { visible?: (path: string) => boolean; changed?: Record<string, string> } = {}) =>
      searchMemory(s.semantic, snapshot("c2", { ...NOTES, ...options.changed }).files, query, { visible: options.visible, limit: 5 });
    return { ...s, search };
  }

  it("finds a note that shares no word with the query", async () => {
    const { search } = await ready();
    const result = await search("automobile");
    assert.equal(result.mode, "hybrid");
    assert.deepEqual(result.hits.map((h) => [h.path, h.byMeaning]), [["notes/garage.md", true]]);
    assert.match(result.hits[0]!.snippet, /tyres/);
  });

  it("keeps exact words first, leaves out what is unrelated, and respects what a connection may see", async () => {
    const { search } = await ready();
    const tuner = await search("tuner latency");
    assert.equal(tuner.hits[0]?.path, "projects/string-tuner.md");
    assert.equal(tuner.hits[0]?.byMeaning, false);
    assert.equal((await search("quantum chromodynamics")).hits.length, 0);
    const hidden = await search("automobile", { visible: (path) => !path.startsWith("notes/") });
    assert.deepEqual(hidden.hits, []);
  });

  it("finds a note saved after the index's last step, and what was added to an old one", async () => {
    const { search } = await ready();
    const latency = "# Tuner latency on Android\n\nTuner latency: 40 ms on a Pixel.\n";
    const created = await search("tuner latency", { changed: { "notes/tuner-latency.md": latency } });
    assert.equal(created.hits[0]?.path, "notes/tuner-latency.md");
    assert.ok(created.hits.some((hit) => hit.path === "projects/string-tuner.md"), "next to the indexed note about it");
    const garage = `${NOTES["notes/garage.md"]}\nThe tuner latency test ran here.\n`;
    const edited = await search("tuner latency", { changed: { "notes/garage.md": garage } });
    assert.ok(edited.hits.some((hit) => hit.path === "notes/garage.md"));
  });

  it("quotes the passage that matched where it is now", async () => {
    const { search } = await ready();
    const moved = `# Garage\n\n${"Opening hours and address.\n\n".repeat(8)}Car tyres, brakes.\n`;
    const longer = await search("automobile", { changed: { "notes/garage.md": moved } });
    assert.ok(longer.hits[0]!.snippet.length > 0);
    const tuner = "# String Tuner\n\nShort now.\n";
    const shorter = await search("microphone calibrated desktop", { changed: { "projects/string-tuner.md": tuner } });
    for (const hit of shorter.hits) assert.ok(hit.snippet, `${hit.path} has a snippet`);
  });

  it("ranks by similarity plus a small keyword boost, keeps only notes close to the best, and quotes the passage that matched", () => {
    const files = snapshot("c", Object.fromEntries([
      ["a.md", "# A\n\n### First entry\n\nalpha one\n\n### Second entry\n\nalpha two"],
      ["b.md", "# B\n\nbeta"],
      ["c.md", "# C\n\ngamma"],
      ["d.md", "# D\n\ndelta"],
    ])).files;
    const hits = combine(
      [
        { path: "a.md", score: 10, snippet: "alpha one (the keyword window)" },
        { path: "d.md", score: 2, snippet: "delta" },
      ],
      [
        { path: "b.md", line: 2, heading: "", score: 0.7 },
        { path: "a.md", line: 6, heading: "Second entry", score: 0.62 },
        { path: "c.md", line: 2, heading: "", score: 0.55 }, // more than 0.1 below the best
        { path: "d.md", line: 2, heading: "", score: 0.3 }, // a weak keyword hit, far below
      ],
      files,
      { limit: 5, indexed: () => true },
    );
    assert.deepEqual(hits.map((h) => [h.path, h.score, h.byMeaning, h.snippet]), [
      ["b.md", 0.7, true, "beta"],
      ["a.md", 0.67, false, "Second entry · alpha two"],
    ]);
  });
});

describe("Workers AI", () => {
  const vectors = (texts: string[]) => texts.map((text) => Array.from({ length: DIMS }, () => text.length));
  const ai = (answer: (texts: string[]) => unknown) => {
    const batches: string[][] = [];
    const run = async (_model: string, { text }: { text: string[] }) => (batches.push(text), answer(text));
    return { embed: workersAiEmbed({ run } as unknown as Ai), batches };
  };

  it("embeds long lists in batches, and gives the vectors back in order", async () => {
    const texts = Array.from({ length: 70 }, (_, i) => "x".repeat(i + 1));
    const { embed, batches } = ai((batch) => ({ data: vectors(batch) }));
    const answer = await embed(texts);
    assert.deepEqual(batches.map((batch) => batch.length), [32, 32, 6]);
    assert.deepEqual(answer.map((vector) => vector[0]), texts.map((text) => text.length));
  });

  it("refuses an answer that isn't one vector of the right size per text", async () => {
    for (const answer of [null, {}, { data: [] }, { data: [[1, 2, 3]] }, { data: ["no"] }]) {
      await assert.rejects(ai(() => answer).embed(["one"]), /without the expected embeddings/, JSON.stringify(answer));
    }
  });
});
