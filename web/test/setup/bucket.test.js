import assert from "node:assert/strict";
import { test } from "node:test";

import { ensureBucket } from "../../setup/js/steps/bucket.js";
import { FakeWeb, failure } from "./fake_google.js";

const B = "https://storage.googleapis.com/storage/v1/b";

test("an existing bucket is used as it is", async () => {
  const web = new FakeWeb({ [`GET ${B}/p-tofu-state`]: { body: {} } });
  assert.equal(await ensureBucket(web.google(), "p"), "p-tofu-state");
  assert.equal(web.calls.length, 1);
});

test("a missing bucket is created private, versioned and pruned", async () => {
  const web = new FakeWeb({
    [`GET ${B}/p-tofu-state`]: failure(404),
    [`POST ${B}?project=p`]: { body: {} },
  });
  await ensureBucket(web.google(), "p");
  const spec = web.called("POST", B)[0]?.body;
  assert.equal(spec.versioning.enabled, true);
  assert.equal(spec.iamConfiguration.publicAccessPrevention, "enforced");
  assert.equal(spec.lifecycle.rule[0].condition.numNewerVersions, 5);
});

test("other errors stop setup", async () => {
  const web = new FakeWeb({ [`GET ${B}/p-tofu-state`]: failure(403, "no access") });
  await assert.rejects(ensureBucket(web.google(), "p"), /no access/);
});
