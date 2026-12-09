/** What the student needs once the instance runs: its URL, owner code and connect links. */

import { REGION, SERVICE } from "../config.js";

const SECRETS = "https://secretmanager.googleapis.com/v1";

/**
 * The instance's URL; Cloud Run URLs follow from the project number.
 * @param {string} number
 */
export function serviceUrl(number) {
  return `https://${SERVICE}-${number}.${REGION}.run.app`;
}

/**
 * The owner code that OpenTofu stored in Secret Manager.
 * @param {import("../google/api.js").Google} google
 * @param {string} projectId
 * @returns {Promise<string>}
 */
export async function ownerCode(google, projectId) {
  const url = `${SECRETS}/projects/${projectId}/secrets/olat-mcp-owner-code/versions/latest:access`;
  const secret = await google.call("GET", url);
  return atob(secret.payload.data);
}

/**
 * A two-minute link that marks this browser as the owner's, then opens Claude.
 * @param {string} instance
 * @param {string} code
 * @param {typeof fetch} [fetcher]
 * @returns {Promise<string>}
 */
export async function pairLink(instance, code, fetcher = globalThis.fetch.bind(globalThis)) {
  const headers = { Authorization: `Bearer ${code}` };
  const response = await fetcher(`${instance}/pair`, { method: "POST", headers });
  if (!response.ok) {
    throw new Error(`Your instance answered HTTP ${response.status}. Try again in a minute.`);
  }
  return (await response.json()).url;
}
