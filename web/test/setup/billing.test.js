import assert from "node:assert/strict";
import { test } from "node:test";

import { accountId, ensureBilling } from "../../setup/js/steps/billing.js";
import { FakeWeb } from "./fake_google.js";

const BILLING = "https://cloudbilling.googleapis.com/v1";
const INFO = `${BILLING}/projects/p/billingInfo`;
const A = { name: "billingAccounts/AAA", displayName: "Mine" };
const B = { name: "billingAccounts/BBB", displayName: "Other" };

/** @param {Partial<import("../../setup/js/flow.js").Ui>} overrides */
function ui(overrides = {}) {
  return {
    step() {},
    buildLogs() {},
    chooseAccount: async () => assert.fail("should not ask"),
    needBillingAccount: async () => assert.fail("should not ask"),
    ...overrides,
  };
}

/** @param {...(object[] | undefined)} pages answers to successive account lists */
function web(...pages) {
  return new FakeWeb({
    [`GET ${INFO}`]: { body: {} },
    [`PUT ${INFO}`]: { body: {} },
    [`GET ${BILLING}/billingAccounts`]: () => ({ body: { billingAccounts: pages.shift() } }),
  });
}

test("an already linked account is kept", async () => {
  const linked = new FakeWeb({ [`GET ${INFO}`]: { body: { billingAccountName: A.name } } });
  assert.equal(await ensureBilling(linked.google(), ui(), "p"), A.name);
  assert.equal(linked.calls.length, 1);
});

test("the only open account is linked without asking", async () => {
  const fake = web([A]);
  assert.equal(await ensureBilling(fake.google(), ui(), "p"), A.name);
  assert.deepEqual(fake.called("PUT", INFO)[0]?.body, { billingAccountName: A.name });
});

test("with several accounts the student chooses", async () => {
  const fake = web([A, B]);
  const chosen = await ensureBilling(fake.google(), ui({ chooseAccount: async () => B.name }), "p");
  assert.equal(chosen, B.name);
});

test("without an account the student creates one first", async () => {
  let asked = 0;
  const fake = web(undefined, [A]);
  const needBillingAccount = async () => {
    asked++;
  };
  assert.equal(await ensureBilling(fake.google(), ui({ needBillingAccount }), "p"), A.name);
  assert.equal(asked, 1);
});

test("accountId strips the prefix", () => {
  assert.equal(accountId("billingAccounts/0123-4567"), "0123-4567");
});
