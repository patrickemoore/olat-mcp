/** Turn on the APIs that OpenTofu and Cloud Build need before the first deploy. */

import { BOOTSTRAP_APIS } from "../config.js";
import { retry } from "../google/retry.js";

const USAGE = "https://serviceusage.googleapis.com/v1";

/**
 * Enable :data:`BOOTSTRAP_APIS` on ``projectId`` and wait until they are on.
 * @param {import("../google/api.js").Google} google
 * @param {string} projectId
 */
export async function enableApis(google, projectId) {
  const url = `${USAGE}/projects/${projectId}/services:batchEnable`;
  const operation = await retry(() => google.call("POST", url, { serviceIds: BOOTSTRAP_APIS }), {
    sleep: google.sleep,
  });
  await google.finish(USAGE, operation);
}
