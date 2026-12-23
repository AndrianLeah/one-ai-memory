#!/usr/bin/env node
// `npm run update`: what it does is at the top of update.ts.
import { start } from "./start.mjs";

await start(() => import("./update.ts"));
