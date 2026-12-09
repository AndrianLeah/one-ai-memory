/** Small byte helpers that work the same in Workers and Node. */

import { remembered } from "./memo.ts";

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8");

export const utf8 = (text: string): Uint8Array => encoder.encode(text);
export const fromUtf8 = (bytes: Uint8Array): string => decoder.decode(bytes);

/** A text's size in UTF-8 bytes, as a note's size is shown and checked. */
export const byteSize = remembered((text: string): number => encoder.encode(text).byteLength);

/** Git's object id for a file's exact bytes: sha1("blob <len>\0" + bytes). */
export async function gitBlobSha(bytes: Uint8Array): Promise<string> {
  const header = utf8(`blob ${bytes.byteLength}\0`);
  const object = new Uint8Array(header.byteLength + bytes.byteLength);
  object.set(header, 0);
  object.set(bytes, header.byteLength);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-1", object));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function fromBase64(text: string): Uint8Array {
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
export async function readAtMost(stream: ReadableStream<Uint8Array> | null, max: number): Promise<Uint8Array> {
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
export function gunzipAtMost(bytes: Uint8Array, max: number): Promise<Uint8Array> {
  return readAtMost(new Response(bytes).body!.pipeThrough(new DecompressionStream("gzip")), max);
}
