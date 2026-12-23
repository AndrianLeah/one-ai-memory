/** Where the wizard is, read from the server's status: the four steps of the rail, and what each one says. */

import type { SetupStatus } from "../../api/index.ts";
import type { MessageKey } from "../../i18n/translate.ts";

export type Wizard = Extract<SetupStatus, { mode: "wizard" }>;

/** "signin" is still step 1 (the app exists, the owner is not in yet). */
const STEP_NUMBER: Record<Wizard["step"], number> = { github: 1, signin: 1, repo: 2, profile: 3, connect: 4, done: 4 };

const RAIL: ReadonlyArray<{ name: MessageKey; sub: MessageKey }> = [
  { name: "setup.step1.name", sub: "setup.step1.sub" },
  { name: "setup.step2.name", sub: "setup.step2.sub" },
  { name: "setup.step3.name", sub: "setup.step3.sub" },
  { name: "setup.step4.name", sub: "setup.step4.sub" },
];

export interface RailStep {
  n: number;
  state: "done" | "current" | "todo";
  name: MessageKey;
  sub: { key: MessageKey; values?: Record<string, string> };
}

/** A step already done says what came of it (the app, the repository) instead of what it will do. */
export function railOf(status: Wizard): RailStep[] {
  const current = STEP_NUMBER[status.step];
  const repo = status.repo?.split("/").pop();
  return RAIL.map((step, index) => {
    const n = index + 1;
    const state = n < current ? "done" : n === current ? "current" : "todo";
    let sub: RailStep["sub"] = { key: step.sub };
    if (state === "done" && n === 1 && status.app) sub = { key: "setup.step1.subDone", values: { name: status.app.name } };
    if (state === "done" && n === 2 && repo) sub = { key: "setup.step2.subDone", values: { repo } };
    return { n, state, name: step.name, sub };
  });
}
