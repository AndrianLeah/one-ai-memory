/** Addresses the interface builds from what the server or GitHub sends: only the ones it means to open. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { commitUrl, dashboardUrl, fileUrl, githubUrl, installationIdIn, installationIdOf, repoName, repoUrl } from "../web/src/outside.ts";

describe("links outside the app", () => {
  it("open GitHub only for names and addresses that are GitHub's", () => {
    assert.equal(repoName("octocat/one-ai-memory"), "octocat/one-ai-memory");
    assert.equal(repoName("octocat/one/ai"), null);
    assert.equal(repoName(null), null);
    assert.equal(repoUrl("octocat/one-ai-memory"), "https://github.com/octocat/one-ai-memory");
    assert.equal(fileUrl("octocat/x", "main", "projects/a b#1.md"), "https://github.com/octocat/x/blob/main/projects/a%20b%231.md");
    assert.equal(commitUrl("octocat/x", "0123456789abcdef"), "https://github.com/octocat/x/commit/0123456789abcdef");
    assert.equal(commitUrl("octocat/x", "not-a-sha"), null);
    assert.equal(commitUrl(null, "0123456"), null);
    assert.equal(githubUrl("https://github.com/octocat"), "https://github.com/octocat");
    assert.equal(githubUrl("https://github.com.evil.example/"), null);
    assert.equal(githubUrl("javascript:alert(1)"), null);
  });

  it("open the Worker's page in Cloudflare, or the dashboard when its name is not known", () => {
    assert.match(dashboardUrl("one-ai-memory"), /\/services\/view\/one-ai-memory\/production\/deployments$/);
    assert.equal(dashboardUrl(null), "https://dash.cloudflare.com");
    assert.equal(dashboardUrl("a/../b"), "https://dash.cloudflare.com");
  });

  it("read the installation GitHub comes back with", () => {
    assert.equal(installationIdIn("?installation_id=123&setup_action=install"), 123);
    assert.equal(installationIdIn("?installation_id=0"), null);
    assert.equal(installationIdIn("?installation_id=12x"), null);
    assert.equal(installationIdIn(""), null);
    assert.equal(installationIdOf("https://github.com/settings/installations/42"), 42);
    assert.equal(installationIdOf(null), null);
  });
});
