import assert from "node:assert/strict";
import { test } from "node:test";

import { setUp } from "../../setup/js/flow.js";
import { FakeWeb } from "./fake_google.js";

const CRM = "https://cloudresourcemanager.googleapis.com";
const BUILDS = "https://cloudbuild.googleapis.com/v1/projects/olat-mcp-new/builds";
const DONE = { name: "operations/x", done: true, response: {} };

/** Every Google and GitHub answer for a first-time setup that ends with ``status``. */
function firstTime(status = "SUCCESS") {
  return new FakeWeb({
    "GET https://api.github.com/": { body: { tag_name: "v0.2.0" } },
    [`GET ${CRM}/v3/projects:search`]: { body: {} },
    [`POST ${CRM}/v3/projects`]: { body: { name: "operations/x" } },
    [`GET ${CRM}/v3/operations`]: { body: DONE },
    "GET https://cloudbilling.googleapis.com/v1/projects/": { body: {} },
    "GET https://cloudbilling.googleapis.com/v1/billingAccounts": {
      body: { billingAccounts: [{ name: "billingAccounts/AAA", displayName: "Mine" }] },
    },
    "PUT https://cloudbilling.googleapis.com/v1/projects/": { body: {} },
    "POST https://serviceusage.googleapis.com/": { body: DONE },
    "GET https://storage.googleapis.com/": { status: 404, body: {} },
    "POST https://storage.googleapis.com/": { body: {} },
    "POST https://iam.googleapis.com/": { body: {} },
    [`POST ${CRM}/v1/projects/`]: { body: {} },
    [`POST ${BUILDS}`]: { body: { metadata: { build: { id: "b", status: "QUEUED" } } } },
    [`GET ${BUILDS}/b`]: { body: { id: "b", status } },
    "GET https://secretmanager.googleapis.com/": { body: { payload: { data: btoa("owner") } } },
  });
}

/** @param {string[]} log */
function ui(log) {
  return {
    /** @param {string} step @param {string} state @param {string} [detail] */
    step: (step, state, detail = "") => log.push(`${step}:${state}${detail ? `:${detail}` : ""}`),
    chooseAccount: async () => assert.fail("one account needs no choice"),
    needBillingAccount: async () => assert.fail("has an account"),
    buildLogs: (/** @type {string} */ url) => log.push(`logs:${url}`),
  };
}

test("a first-time setup creates everything and returns the instance", async () => {
  const web = firstTime();
  const created = { projectId: "olat-mcp-new", name: "projects/42" };
  web.routes[`GET ${CRM}/v3/operations`] = { body: { ...DONE, response: created } };
  /** @type {string[]} */
  const log = [];
  const instance = await setUp(web.google(), ui(log));
  assert.deepEqual(instance, {
    instance: "https://olat-mcp-42.europe-west6.run.app",
    code: "owner",
    projectId: "olat-mcp-new",
    version: "0.2.0",
  });
  assert.ok(log.includes("release:done:v0.2.0"));
  assert.ok(log.includes("billing:done:AAA"));
  assert.ok(log.includes("logs:"));
  const env = web.called("POST", BUILDS)[0]?.body.steps[0].env;
  assert.ok(env.includes("BILLING=AAA") && env.includes("VERSION=0.2.0"));
});

test("a failed deploy says so", async () => {
  const web = firstTime("FAILURE");
  web.routes[`GET ${CRM}/v3/projects:search`] = {
    body: { projects: [{ projectId: "olat-mcp-new", name: "projects/42" }] },
  };
  await assert.rejects(setUp(web.google(), ui([])), /ended with FAILURE/);
  assert.equal(web.called("POST", `${CRM}/v3/projects`).length, 0);
});
