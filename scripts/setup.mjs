#!/usr/bin/env node
// `npm run setup`: what it does is at the top of setup.ts.
import { start } from "./start.mjs";

await start(() => import("./setup.ts"));
