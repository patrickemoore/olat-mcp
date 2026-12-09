/** The service account that runs the deploy in Cloud Build. It may only write logs. */

import { ApiError } from "../google/api.js";
import { retry } from "../google/retry.js";

const IAM = "https://iam.googleapis.com/v1";
const CRM = "https://cloudresourcemanager.googleapis.com/v1";
const ACCOUNT = "olat-mcp-setup";
const ROLE = "roles/logging.logWriter";

/** @param {string} projectId */
export function builderEmail(projectId) {
  return `${ACCOUNT}@${projectId}.iam.gserviceaccount.com`;
}

/**
 * Create the builder account unless it exists, and let it write build logs.
 * @param {import("../google/api.js").Google} google
 * @param {string} projectId
 * @returns {Promise<string>} its email
 */
export async function ensureBuilder(google, projectId) {
  const body = { accountId: ACCOUNT, serviceAccount: { displayName: "olat-mcp setup page" } };
  try {
    await google.call("POST", `${IAM}/projects/${projectId}/serviceAccounts`, body);
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 409)) {
      throw error;
    }
  }
  const email = builderEmail(projectId);
  // A new account takes a few seconds before IAM policies can name it.
  await retry(() => grant(google, projectId, `serviceAccount:${email}`), { sleep: google.sleep });
  return email;
}

/**
 * Add ``member`` to :data:`ROLE` on the project, unless it is there already.
 * @param {import("../google/api.js").Google} google
 * @param {string} projectId
 * @param {string} member
 */
async function grant(google, projectId, member) {
  const url = `${CRM}/projects/${projectId}`;
  const policy = await google.call("POST", `${url}:getIamPolicy`, {});
  /** @type {{ role: string, members: string[] }[]} */
  const bindings = policy.bindings ?? [];
  const binding = bindings.find((b) => b.role === ROLE);
  if (binding?.members.includes(member)) {
    return;
  }
  if (binding) {
    binding.members.push(member);
  } else {
    bindings.push({ role: ROLE, members: [member] });
  }
  await google.call("POST", `${url}:setIamPolicy`, { policy: { ...policy, bindings } });
}
