/** Run the deploy in Cloud Build and wait for it. */

import { escaped } from "./script.js";

const BUILD = "https://cloudbuild.googleapis.com/v1";
const DONE = new Set(["SUCCESS", "FAILURE", "INTERNAL_ERROR", "TIMEOUT", "CANCELLED", "EXPIRED"]);

/** @typedef {{ id: string, status: string, logUrl?: string }} Build */
/** @typedef {{ projectId: string, billing: string, bucket: string, version: string, builder: string, token: string }} Deploy */

/**
 * The Cloud Build request for ``deploy``. The token lets OpenTofu act as the student, as
 * `gcloud auth print-access-token` does for the CLI; it expires within the hour.
 * @param {Deploy} deploy
 */
export function buildRequest(deploy) {
  const env = [
    `PROJECT=${deploy.projectId}`,
    `BILLING=${deploy.billing}`,
    `BUCKET=${deploy.bucket}`,
    `VERSION=${deploy.version}`,
    `GOOGLE_OAUTH_ACCESS_TOKEN=${deploy.token}`,
  ];
  return {
    steps: [{ name: "alpine:3.22", entrypoint: "sh", args: ["-c", escaped()], env }],
    serviceAccount: `projects/${deploy.projectId}/serviceAccounts/${deploy.builder}`,
    options: { logging: "CLOUD_LOGGING_ONLY" },
    timeout: "1200s",
  };
}

/**
 * Start the deploy; return the build as Cloud Build first reports it.
 * @param {import("../google/api.js").Google} google
 * @param {Deploy} deploy
 * @returns {Promise<Build>}
 */
export async function startBuild(google, deploy) {
  const url = `${BUILD}/projects/${deploy.projectId}/builds`;
  const operation = await google.call("POST", url, buildRequest(deploy));
  return operation.metadata.build;
}

/**
 * Poll ``build`` until it ends; return the final build.
 * @param {import("../google/api.js").Google} google
 * @param {string} projectId
 * @param {Build} build
 * @returns {Promise<Build>}
 */
export async function waitForBuild(google, projectId, build) {
  let current = build;
  while (!DONE.has(current.status)) {
    await google.sleep(5000);
    current = await google.call("GET", `${BUILD}/projects/${projectId}/builds/${build.id}`);
  }
  return current;
}
