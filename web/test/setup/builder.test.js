import assert from "node:assert/strict";
import { test } from "node:test";

import { ensureBuilder } from "../../setup/js/steps/builder.js";
import { FakeWeb, failure } from "./fake_google.js";

const IAM = "https://iam.googleapis.com/v1/projects/p/serviceAccounts";
const CRM = "https://cloudresourcemanager.googleapis.com/v1/projects/p";
const MEMBER = "serviceAccount:olat-mcp-setup@p.iam.gserviceaccount.com";

/** @param {object} account @param {object} policy */
function web(account, policy) {
  return new FakeWeb({
    [`POST ${IAM}`]: account,
    [`POST ${CRM}:getIamPolicy`]: { body: policy },
    [`POST ${CRM}:setIamPolicy`]: { body: {} },
  });
}

test("a new account gets a new log writer binding", async () => {
  const fake = web({ body: {} }, { etag: "e1" });
  assert.equal(await ensureBuilder(fake.google(), "p"), "olat-mcp-setup@p.iam.gserviceaccount.com");
  const set = fake.called("POST", `${CRM}:setIamPolicy`)[0]?.body;
  assert.deepEqual(set.policy, {
    etag: "e1",
    bindings: [{ role: "roles/logging.logWriter", members: [MEMBER] }],
  });
});

test("an existing binding is extended, and left alone if it already has the account", async () => {
  const other = { role: "roles/logging.logWriter", members: ["user:a@b.c"] };
  const fake = web(failure(409), { bindings: [other] });
  await ensureBuilder(fake.google(), "p");
  assert.deepEqual(fake.called("POST", `${CRM}:setIamPolicy`)[0]?.body.policy.bindings[0].members, [
    "user:a@b.c",
    MEMBER,
  ]);
  const done = web(failure(409), {
    bindings: [{ role: "roles/logging.logWriter", members: [MEMBER] }],
  });
  await ensureBuilder(done.google(), "p");
  assert.equal(done.called("POST", `${CRM}:setIamPolicy`).length, 0);
});

test("other errors creating the account stop setup", async () => {
  await assert.rejects(ensureBuilder(web(failure(403, "denied"), {}).google(), "p"), /denied/);
});
