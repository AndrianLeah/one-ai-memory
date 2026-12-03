/**
 * Smoke test entry for the real Workers runtime (workerd): serves handleMcp()
 * with fixed test credentials and an in-memory GitHub. Never deployed.
 *   terminal 1: npm run smoke:worker
 *   terminal 2: npm run smoke:client
 */

import { handleMcp } from "../../src/mcp.ts";
import { FakeGitHub, FakeKV } from "../helpers.ts";

const github = new FakeGitHub({ "context.md": "# Chi sono\n\nTest nel runtime di Cloudflare.\n" });
const kv = new FakeKV();

export default {
  fetch(request: Request): Promise<Response> {
    return handleMcp(
      request,
      { MEMORY_REPO: github.repo, MEMORY_BRANCH: "main", GITHUB_TOKEN: github.token, ALLOWED_GITHUB_USER_ID: "42", OAUTH_KV: kv },
      { props: { githubId: "42", login: "me", label: "workerd smoke", clientName: "smoke" }, scope: ["memory:read", "memory:write"] },
      { fetch: github.fetch },
    );
  },
};
