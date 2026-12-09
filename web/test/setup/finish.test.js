import assert from "node:assert/strict";
import { test } from "node:test";

import { latestVersion } from "../../setup/js/release.js";
import { ownerCode, pairLink, serviceUrl } from "../../setup/js/steps/finish.js";
import { FakeWeb } from "./fake_google.js";

const SECRET =
  "https://secretmanager.googleapis.com/v1/projects/p/secrets/olat-mcp-owner-code/versions/latest:access";
const RELEASE = "https://api.github.com/repos/patrickemoore/olat-mcp/releases/latest";

test("the service URL follows from the project number", () => {
  assert.equal(serviceUrl("123"), "https://olat-mcp-123.europe-west6.run.app");
});

test("ownerCode decodes the secret", async () => {
  const web = new FakeWeb({ [`GET ${SECRET}`]: { body: { payload: { data: btoa("code-1") } } } });
  assert.equal(await ownerCode(web.google(), "p"), "code-1");
});

test("pairLink asks the instance for a ticket with the owner code", async () => {
  const web = new FakeWeb({
    "POST https://i.test/pair": { body: { url: "https://i.test/remember?ticket=t" } },
  });
  assert.equal(
    await pairLink("https://i.test", "c", web.fetch),
    "https://i.test/remember?ticket=t",
  );
  assert.equal(web.calls[0]?.headers.Authorization, "Bearer c");
  const down = new FakeWeb({ "POST https://i.test/pair": { status: 503 } });
  await assert.rejects(pairLink("https://i.test", "c", down.fetch), /HTTP 503/);
});

test("latestVersion reads the newest release tag", async () => {
  const web = new FakeWeb({ [`GET ${RELEASE}`]: { body: { tag_name: "v0.2.0" } } });
  assert.equal(await latestVersion(web.fetch), "0.2.0");
  const odd = new FakeWeb({ [`GET ${RELEASE}`]: { body: { tag_name: "v1; rm -rf" } } });
  await assert.rejects(latestVersion(odd.fetch), /Unexpected release tag/);
  const limited = new FakeWeb({ [`GET ${RELEASE}`]: { status: 403 } });
  await assert.rejects(latestVersion(limited.fetch), /HTTP 403/);
});
