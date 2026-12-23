/** A note as the server has it now, whatever the page has read. */

import { ApiError, type MemoryFile, request } from "../../api/index.ts";

/** Null when it is gone. */
export async function noteNow(path: string): Promise<MemoryFile | null> {
  try {
    return await request("GET /api/file", { query: { path } });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}
