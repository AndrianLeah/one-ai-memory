// The WebAssembly module behind search by meaning (src/search.wasm), written out
// byte by byte so that it needs no toolchain: `node scripts/search-wasm.mjs`
// writes it again, and test/semantic.test.ts checks the committed file is these
// exact bytes.
//
// Why WebAssembly: a personal Worker gets few requests, so most of them land in a
// fresh isolate where JavaScript loops still run in V8's interpreter; comparing a
// query with 2,000 vectors that way took up to 38 ms of CPU, over the free plan's
// 10 ms. WebAssembly is compiled before it runs: the same search takes 2 to 4 ms.
//
// Two functions over one exported, growable memory (all offsets in bytes, all
// values little-endian; the caller lays the data out and grows the memory):
//
//   hamming(n, words, q, bits, out)
//     out[i] = Σ popcnt(q32[w] ^ bits32[i·words + w])   for i < n, w < words
//     The distance between the query's sign bits and each passage's.
//
//   dots(count, dims, q, idx, vectors, out)
//     out[j] = Σ q8[k] · vectors8[idx[j]·dims + k]     for j < count, k < dims
//     Int8 dot products for the chosen passages only (idx: Int32 indexes).

import { realpathSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const OP = {
  block: 0x02,
  loop: 0x03,
  br: 0x0c,
  br_if: 0x0d,
  end: 0x0b,
  get: 0x20,
  set: 0x21,
  i32: 0x41,
  eqz: 0x45,
  lt_u: 0x49,
  popcnt: 0x69,
  add: 0x6a,
  mul: 0x6c,
  xor: 0x73,
  shl: 0x74,
  load: 0x28,
  load8_s: 0x2c,
  store: 0x36,
};
const I32 = 0x7f;

/** An unsigned number in LEB128. @param {number} n */
const uleb = (n) => {
  /** @type {number[]} */
  const out = [];
  do {
    let byte = n & 0x7f;
    n >>>= 7;
    if (n) byte |= 0x80;
    out.push(byte);
  } while (n);
  return out;
};
/** A signed number in LEB128. @param {number} n @returns {number[]} */
const sleb = (n) => {
  /** @type {number[]} */
  const out = [];
  for (;;) {
    const byte = n & 0x7f;
    n >>= 7;
    if ((n === 0 && !(byte & 0x40)) || (n === -1 && byte & 0x40)) return [...out, byte];
    out.push(byte | 0x80);
  }
};
/** A list: how many items, then the items. @param {number[][]} items */
const vec = (items) => [...uleb(items.length), ...items.flat()];
/** @param {number} id @param {number[]} bytes */
const section = (id, bytes) => [id, ...uleb(bytes.length), ...bytes];
/** @param {string} text */
const name = (text) => vec([...text].map((ch) => [ch.charCodeAt(0)]));

/** @param {number} i */
const get = (i) => [OP.get, i];
/** @param {number} i */
const set = (i) => [OP.set, i];
/** A constant. @param {number} n */
const c = (n) => [OP.i32, ...sleb(n)];
const times4 = [...c(2), OP.shl];
/** for (i = 0; i < limit; i++) { body } @param {number} i @param {number} limit @param {number[]} body */
const forLoop = (i, limit, body) => [
  ...c(0), ...set(i),
  OP.block, 0x40, OP.loop, 0x40,
  ...get(i), ...get(limit), OP.lt_u, OP.eqz, OP.br_if, 1,
  ...body,
  ...get(i), ...c(1), OP.add, ...set(i),
  OP.br, 0, OP.end, OP.end,
];
const load8 = [OP.load8_s, 0, 0];
const load32 = [OP.load, 2, 0];
const store32 = [OP.store, 2, 0];

// hamming(n 0, words 1, q 2, bits 3, out 4); locals: i 5, w 6, sum 7, row 8
const hamming = [
  ...get(3), ...set(8),
  ...forLoop(5, 0, [
    ...c(0), ...set(7),
    ...forLoop(6, 1, [
      ...get(2), ...get(6), ...times4, OP.add, ...load32,
      ...get(8), ...get(6), ...times4, OP.add, ...load32,
      OP.xor, OP.popcnt, ...get(7), OP.add, ...set(7),
    ]),
    ...get(4), ...get(5), ...times4, OP.add, ...get(7), ...store32,
    ...get(8), ...get(1), ...times4, OP.add, ...set(8),
  ]),
];

// dots(count 0, dims 1, q 2, idx 3, vectors 4, out 5); locals: j 6, k 7, sum 8, row 9
const dots = forLoop(6, 0, [
  ...get(4), ...get(3), ...get(6), ...times4, OP.add, ...load32, ...get(1), OP.mul, OP.add, ...set(9),
  ...c(0), ...set(8),
  ...forLoop(7, 1, [
    ...get(2), ...get(7), OP.add, ...load8,
    ...get(9), ...get(7), OP.add, ...load8,
    OP.mul, ...get(8), OP.add, ...set(8),
  ]),
  ...get(5), ...get(6), ...times4, OP.add, ...get(8), ...store32,
]);

/** A function's body: how many i32 locals, then its code. @param {number} locals @param {number[]} code */
const body = (locals, code) => {
  const bytes = [...vec([[...uleb(locals), I32]]), ...code, OP.end];
  return [...uleb(bytes.length), ...bytes];
};
/** The type of a function of n i32 parameters and no result. @param {number} n */
const params = (n) => [0x60, ...vec(Array.from({ length: n }, () => [I32])), 0x00];

/** The module's bytes. */
export function searchWasm() {
  return new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, // "\0asm", version 1
    ...section(1, vec([params(5), params(6)])), // types
    ...section(3, vec([[0], [1]])), // functions: hamming, dots
    ...section(5, vec([[0x00, ...uleb(1)]])), // memory: 1 page to start, growable
    ...section(7, vec([[...name("memory"), 0x02, 0], [...name("hamming"), 0x00, 0], [...name("dots"), 0x00, 1]])),
    ...section(10, vec([body(4, hamming), body(4, dots)])),
  ]);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = new URL("../src/search.wasm", import.meta.url);
  writeFileSync(target, searchWasm());
  console.log(`Wrote ${fileURLToPath(target)} (${searchWasm().length} bytes).`);
}
