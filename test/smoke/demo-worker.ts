/**
 * The demo's entry for `npm run demo`: demo.ts with search by meaning. Kept apart
 * because only Wrangler can import a .wasm file; test/demo.test.ts imports demo.ts
 * in Node, where the demo searches by keyword only.
 */

import searchModule from "../../src/search.wasm";
import { engineOf } from "../../src/semantic/engine.ts";
import demo, { useSearchEngine } from "./demo.ts";

useSearchEngine(engineOf(searchModule));

export default demo;
