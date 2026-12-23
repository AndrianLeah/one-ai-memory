/** The language the memory is written in, which names its folders and headings: not always the interface's. */

import { type Lang } from "../../../../src/layouts.ts";
import { langOfProposals } from "../../../../src/vocabulary.ts";
import { useApi } from "../../api/index.ts";

/** Until the session is read, the name of the proposals file tells it. */
export const useMemoryLang = (proposalsFile: string): Lang => useApi("GET /api/session").data?.memoryLang ?? langOfProposals(proposalsFile);
