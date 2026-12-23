/** Step 3: the owner introduces themself; their answers become context.md, once. */

import { HttpError } from "../errors.ts";
import { text } from "../http.ts";
import { t } from "../i18n.ts";
import { CONTEXT_FILE } from "../layouts.ts";
import { buildContext } from "../templates.ts";
import { isStarterContext } from "./repository.ts";
import { type ChosenInstallation, memoryOf, type SetupRequest, setupCommit } from "./request.ts";

/**
 * Only over the starter notes' own context.md: a page left open on this step, after the setup went on
 * elsewhere, must not replace the rules written since.
 */
export async function writeProfile(setup: SetupRequest, inst: ChosenInstallation, body: Record<string, unknown>): Promise<void> {
  const content = buildContext(inst.lang, {
    name: text(body.name),
    work: text(body.work),
    answerLanguage: text(body.answerLanguage),
    rules: Array.isArray(body.rules) ? body.rules.filter((rule): rule is string => typeof rule === "string") : undefined,
  });
  const store = await memoryOf(setup, inst);
  const current = await store.read(CONTEXT_FILE);
  if (current?.content === content) return;
  if (current && !isStarterContext(current.content, inst.lang)) throw new HttpError(409, "profileWritten");
  await store.put(CONTEXT_FILE, content, { version: current?.version, ...setupCommit(inst.owner, t(inst.lang, "setupProfile")) });
}
