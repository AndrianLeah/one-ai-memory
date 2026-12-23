#!/usr/bin/env node
// `npm run check`: what it does is at the top of check.ts.
import { start } from "./start.mjs";

await start(() => import("./check.ts"));
