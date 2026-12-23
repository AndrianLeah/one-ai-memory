/** Texts to vectors: Workers AI's model, and the compact form a vector is kept and compared in. */

export const MODEL = "@cf/baai/bge-m3";
export const DIMS = 1024;
export const WORDS = DIMS / 32;

/** Texts per Workers AI call. */
const AI_BATCH = 32;

/** Turns texts into vectors (one per text, in order). */
export type Embed = (texts: string[]) => Promise<number[][]>;

/** Workers AI's bge-m3, through the Worker's `ai` binding. */
export function workersAiEmbed(ai: Ai): Embed {
  return async (texts) => {
    const out: number[][] = [];
    for (let i = 0; i < texts.length; i += AI_BATCH) {
      const batch = texts.slice(i, i + AI_BATCH);
      const result = (await ai.run(MODEL, { text: batch } as never)) as { data?: unknown };
      const data = result?.data;
      if (!Array.isArray(data) || data.length !== batch.length || !data.every((v) => Array.isArray(v) && v.length === DIMS)) {
        throw new Error("Workers AI answered without the expected embeddings.");
      }
      out.push(...(data as number[][]));
    }
    return out;
  };
}

export interface Quantized {
  /** Multiply an int8 dot product by both scales to get the cosine similarity. */
  scale: number;
  q: Int8Array;
  bits: Uint32Array;
}

/** A vector normalised, then as int8 with one scale, and as sign bits. */
export function quantize(vector: ArrayLike<number>): Quantized {
  let norm = 0;
  for (let k = 0; k < DIMS; k++) norm += vector[k]! * vector[k]!;
  norm = Math.sqrt(norm) || 1;
  let max = 0;
  for (let k = 0; k < DIMS; k++) max = Math.max(max, Math.abs(vector[k]! / norm));
  const scale = max / 127 || 1;
  const q = new Int8Array(DIMS);
  const bits = new Uint32Array(WORDS);
  for (let k = 0; k < DIMS; k++) {
    const u = vector[k]! / norm;
    q[k] = Math.max(-127, Math.min(127, Math.round(u / scale)));
    if (u > 0) bits[k >>> 5]! |= 1 << (k & 31);
  }
  return { scale, q, bits };
}
