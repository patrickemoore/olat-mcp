/** Link a billing account to the project; the student creates one in the console if needed. */

import { retry } from "../google/retry.js";

const BILLING = "https://cloudbilling.googleapis.com/v1";
export const CREATE_URL = "https://console.cloud.google.com/billing/create";

/** @typedef {{ name: string, displayName: string }} BillingAccount */

/**
 * The billing account linked to ``projectId`` (``billingAccounts/...``), or "".
 * @param {import("../google/api.js").Google} google
 * @param {string} projectId
 * @returns {Promise<string>}
 */
export async function linkedAccount(google, projectId) {
  const info = await google.call("GET", `${BILLING}/projects/${projectId}/billingInfo`);
  return info.billingAccountName ?? "";
}

/**
 * The open billing accounts the student can use.
 * @param {import("../google/api.js").Google} google
 * @returns {Promise<BillingAccount[]>}
 */
export async function openAccounts(google) {
  const filter = encodeURIComponent("open=true");
  const data = await google.call("GET", `${BILLING}/billingAccounts?filter=${filter}`);
  return data.billingAccounts ?? [];
}

/**
 * Link ``account`` (``billingAccounts/...``) to ``projectId``.
 * @param {import("../google/api.js").Google} google
 * @param {string} projectId
 * @param {string} account
 */
export async function link(google, projectId, account) {
  const body = { billingAccountName: account };
  await google.call("PUT", `${BILLING}/projects/${projectId}/billingInfo`, body);
}

/** @param {string} account ``billingAccounts/0123-...`` */
export function accountId(account) {
  return account.replace("billingAccounts/", "");
}

/**
 * The billing account of ``projectId``, linking one first if there is none.
 * @param {import("../google/api.js").Google} google
 * @param {import("../flow.js").Ui} ui
 * @param {string} projectId
 */
export async function ensureBilling(google, ui, projectId) {
  const linked = await linkedAccount(google, projectId);
  if (linked) {
    return linked;
  }
  let accounts = await openAccounts(google);
  while (accounts.length === 0) {
    await ui.needBillingAccount();
    accounts = await openAccounts(google);
  }
  const [only] = accounts;
  const account = only && accounts.length === 1 ? only.name : await ui.chooseAccount(accounts);
  await retry(() => link(google, projectId, account), { sleep: google.sleep });
  return account;
}
