/**
 * Minimal reader for the gzip'd tarballs GitHub serves for a commit
 * (`git archive` output: ustar headers plus pax extended headers for long paths).
 * Only regular files are returned; everything else is skipped.
 */

export interface TarEntry {
  path: string;
  bytes: Uint8Array;
}

const BLOCK = 512;

export async function readTarGz(stream: ReadableStream<Uint8Array>): Promise<TarEntry[]> {
  const unzipped = stream.pipeThrough(new DecompressionStream("gzip"));
  const buffer = new Uint8Array(await new Response(unzipped).arrayBuffer());
  return parseTar(buffer);
}

export function parseTar(buffer: Uint8Array): TarEntry[] {
  const entries: TarEntry[] = [];
  let offset = 0;
  let longPath: string | undefined;

  while (offset + BLOCK <= buffer.length) {
    const header = buffer.subarray(offset, offset + BLOCK);
    if (header.every((b) => b === 0)) break; // end-of-archive marker

    const name = cString(header, 0, 100);
    const size = octal(header, 124, 12);
    const type = header[156] === 0 ? "0" : String.fromCharCode(header[156]!);
    const isUstar = cString(header, 257, 6).startsWith("ustar");
    const prefix = isUstar ? cString(header, 345, 155) : "";

    const start = offset + BLOCK;
    if (start + size > buffer.length) throw new Error("Truncated tar archive.");
    const data = buffer.subarray(start, start + size);
    offset = start + Math.ceil(size / BLOCK) * BLOCK;

    if (type === "x") {
      longPath = paxRecords(data).get("path") ?? longPath;
      continue;
    }
    if (type === "L") {
      longPath = cString(data, 0, data.length);
      continue;
    }
    if (type === "g") continue; // pax global header (GitHub puts the commit id here)

    const path = longPath ?? (prefix ? `${prefix}/${name}` : name);
    longPath = undefined;
    if (type === "0" || type === "7") entries.push({ path, bytes: data });
  }
  return entries;
}

function cString(bytes: Uint8Array, start: number, length: number): string {
  const field = bytes.subarray(start, start + length);
  const end = field.indexOf(0);
  return new TextDecoder().decode(end === -1 ? field : field.subarray(0, end));
}

function octal(bytes: Uint8Array, start: number, length: number): number {
  if ((bytes[start]! & 0x80) !== 0) throw new Error("Files larger than 8 GB are not supported.");
  const text = cString(bytes, start, length).trim();
  return text ? Number.parseInt(text, 8) : 0;
}

/** Pax records are "<byte length> <key>=<value>\n"; lengths count bytes, not characters. */
function paxRecords(data: Uint8Array): Map<string, string> {
  const records = new Map<string, string>();
  let pos = 0;
  while (pos < data.length) {
    const space = data.indexOf(0x20, pos);
    if (space === -1) break;
    const length = Number.parseInt(new TextDecoder().decode(data.subarray(pos, space)), 10);
    if (!Number.isFinite(length) || length <= 0) break;
    const record = new TextDecoder().decode(data.subarray(space + 1, pos + length - 1));
    const eq = record.indexOf("=");
    if (eq > 0) records.set(record.slice(0, eq), record.slice(eq + 1));
    pos += length;
  }
  return records;
}
