/** This server's version. package.json's "version" is the only source: the Worker imports it, and the web interface asks the server. */

import pkg from "../package.json" with { type: "json" };

/** The version this Worker was built from. */
export const VERSION: string = pkg.version;

/** Where the releases are announced: fixed here, never taken from a request. */
export const VERSION_URL = "https://andrianleah.github.io/one-ai-memory/version.json";

export const RELEASES_PREFIX = "https://github.com/AndrianLeah/one-ai-memory/releases/";
export const BUNDLE_PREFIX = "https://github.com/AndrianLeah/one-ai-memory/releases/download/";
