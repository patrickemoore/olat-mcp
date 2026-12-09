/** The versioned Cloud Storage bucket that keeps OpenTofu's state, as the CLI makes it. */

import { ApiError } from "../google/api.js";

const STORAGE = "https://storage.googleapis.com/storage/v1";

/** Old state versions hold secrets in plain text, so only the last five are kept. */
const LIFECYCLE = { rule: [{ action: { type: "Delete" }, condition: { numNewerVersions: 5 } }] };

/** @param {string} projectId */
export function bucketName(projectId) {
  return `${projectId}-tofu-state`;
}

/**
 * Create the state bucket unless it exists; return its name.
 * @param {import("../google/api.js").Google} google
 * @param {string} projectId
 * @returns {Promise<string>}
 */
export async function ensureBucket(google, projectId) {
  const name = bucketName(projectId);
  try {
    await google.call("GET", `${STORAGE}/b/${name}`);
    return name;
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404)) {
      throw error;
    }
  }
  await google.call("POST", `${STORAGE}/b?project=${projectId}`, bucketSpec(name));
  return name;
}

/** @param {string} name */
function bucketSpec(name) {
  return {
    name,
    location: "US-CENTRAL1", // in Cloud Storage's always-free regions
    versioning: { enabled: true },
    lifecycle: LIFECYCLE,
    iamConfiguration: {
      uniformBucketLevelAccess: { enabled: true },
      publicAccessPrevention: "enforced",
    },
  };
}
