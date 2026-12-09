import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { TOFU_VERSION } from "../../setup/js/config.js";
import { buildRequest, startBuild, waitForBuild } from "../../setup/js/steps/build.js";
import { escaped, SCRIPT } from "../../setup/js/steps/script.js";
import { FakeWeb } from "./fake_google.js";

const DEPLOY = {
  projectId: "olat-mcp-x",
  billing: "AAA",
  bucket: "olat-mcp-x-tofu-state",
  version: "0.2.0",
  builder: "olat-mcp-setup@olat-mcp-x.iam.gserviceaccount.com",
  token: "ya29.t",
};
const BUILDS = "https://cloudbuild.googleapis.com/v1/projects/olat-mcp-x/builds";

test("the build runs the script as the builder with values in the environment", () => {
  const request = buildRequest(DEPLOY);
  const [step] = request.steps;
  assert.equal(step?.args[1], escaped());
  assert.ok(step?.env.includes("PROJECT=olat-mcp-x"));
  assert.ok(step?.env.includes("GOOGLE_OAUTH_ACCESS_TOKEN=ya29.t"));
  assert.equal(request.serviceAccount, `projects/olat-mcp-x/serviceAccounts/${DEPLOY.builder}`);
  assert.ok(!SCRIPT.includes("olat-mcp-x"));
});

test("every $ in the step is doubled so Cloud Build leaves it alone", () => {
  assert.equal(escaped().replaceAll("$$", "").includes("$"), false);
  assert.equal(escaped().replaceAll("$$", "$"), SCRIPT);
});

test("the script pins the same OpenTofu and backend as olat-mcp setup", () => {
  const root = new URL("../../../src/olat_mcp/cli/setup/", import.meta.url);
  const tofu = readFileSync(new URL("tofu.py", root), "utf8");
  assert.match(tofu, new RegExp(`TOFU_VERSION = "${TOFU_VERSION}"`));
  const infra = readFileSync(new URL("infra.py", root), "utf8");
  assert.ok(infra.includes('prefix = "olat-mcp"') && SCRIPT.includes('prefix = "olat-mcp"'));
});

test("startBuild returns the build and waitForBuild polls until it ends", async () => {
  let polls = 0;
  const web = new FakeWeb({
    [`POST ${BUILDS}`]: {
      body: { metadata: { build: { id: "b1", status: "QUEUED", logUrl: "https://log" } } },
    },
    [`GET ${BUILDS}/b1`]: () => ({
      body: { id: "b1", status: ++polls > 1 ? "SUCCESS" : "WORKING" },
    }),
  });
  const google = web.google();
  const build = await startBuild(google, DEPLOY);
  assert.equal(build.logUrl, "https://log");
  assert.equal((await waitForBuild(google, "olat-mcp-x", build)).status, "SUCCESS");
  assert.equal(polls, 2);
});
