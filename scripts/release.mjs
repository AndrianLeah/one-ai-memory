#!/usr/bin/env node
// `npm run release -- <version> [--dry-run]`: what it does is at the top of release.ts.
import { start } from "./start.mjs";

await start(() => import("./release.ts"));
