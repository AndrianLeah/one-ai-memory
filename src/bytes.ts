/** Small byte helpers that work the same in Workers and Node. */

import { remembered } from "./memo.ts";

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8");

/** Bytes in memory of their own, as the platform's functions take them (not a view on shared memory). */
export type Bytes = Uint8Array<ArrayBuffer>;

export const utf8 = (text: string): Bytes => encoder.encode(text) as Bytes;
export const fromUtf8 = (bytes: Uint8Array): string => decoder.decode(bytes);

/** A text's size in UTF-8 bytes, as a note's size is shown and checked. */
export const byteSize = remembered((text: string): number => encoder.encode(text).byteLength);

const hex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const digest = async (algorithm: "SHA-1" | "SHA-256", data: string | Uint8Array): Promise<Bytes> =>
  new Uint8Array(await crypto.subtle.digest(algorithm, typeof data === "string" ? utf8(data) : (data as Bytes)));

export const sha256 = (data: string | Uint8Array): Promise<Bytes> => digest("SHA-256", data);
/** The sha256 in lowercase hex. */
export const sha256Hex = async (data: string | Uint8Array): Promise<string> => hex(await sha256(data));

/** Git's object id for a file's exact bytes: sha1("blob <len>\0" + bytes). */
export async function gitBlobSha(bytes: Uint8Array): Promise<string> {
  const header = utf8(`blob ${bytes.byteLength}\0`);
  const object = new Uint8Array(header.byteLength + bytes.byteLength);
  object.set(header, 0);
  object.set(bytes, header.byteLength);
  return hex(await digest("SHA-1", object));
}

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** Base64 for URLs and headers: "-" and "_" instead of "+" and "/", and no padding. */
export const toBase64Url = (bytes: Uint8Array): string => toBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** A secret of 32 random bytes (a session id, an OAuth state, a token), safe in a URL. */
export const randomToken = (): string => toBase64Url(crypto.getRandomValues(new Uint8Array(32)));

export function fromBase64(text: string): Bytes {
  const binary = atob(text.replace(/\s+/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** A body over its size limit: reading stopped as soon as it passed it. */
export class TooLargeError extends Error {
  override name = "TooLargeError";
}

/** Reads a stream to its end, refusing more than `max` bytes (a large answer never sits in memory whole). */
export async function readAtMost(stream: ReadableStream<Uint8Array> | null, max: number): Promise<Bytes> {
  if (!stream) return new Uint8Array(0);
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => undefined);
      throw new TooLargeError(`More than ${max} bytes.`);
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/** Inflates gzip, refusing more than `max` bytes once inflated. */
export function gunzipAtMost(bytes: Uint8Array, max: number): Promise<Bytes> {
  return readAtMost(new Response(bytes as Bytes).body!.pipeThrough(new DecompressionStream("gzip")), max);
}
