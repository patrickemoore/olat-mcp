/** The whole setup, step by step; the page shows progress through ``ui``. */

import { latestVersion } from "./release.js";
import { accountId, ensureBilling } from "./steps/billing.js";
import { ensureBucket } from "./steps/bucket.js";
import { startBuild, waitForBuild } from "./steps/build.js";
import { ensureBuilder } from "./steps/builder.js";
import { ownerCode, serviceUrl } from "./steps/finish.js";
import { createProject, findProject, newProjectId, projectNumber } from "./steps/project.js";
import { enableApis } from "./steps/services.js";

/**
 * @typedef {object} Ui
 * @property {(step: string, state: "run" | "done", detail?: string) => void} step
 * @property {(accounts: import("./steps/billing.js").BillingAccount[]) => Promise<string>} chooseAccount
 * @property {() => Promise<void>} needBillingAccount resolves once the student made one
 * @property {(url: string) => void} buildLogs
 */

/** @typedef {{ instance: string, code: string, projectId: string, version: string }} Instance */

/**
 * Run ``action`` as the step ``name``.
 * @template T
 * @param {Ui} ui
 * @param {string} name
 * @param {() => Promise<T>} action
 * @param {(result: T) => string} [describe]
 * @returns {Promise<T>}
 */
async function track(ui, name, action, describe = () => "") {
  ui.step(name, "run");
  const result = await action();
  ui.step(name, "done", describe(result));
  return result;
}

/**
 * Create or update the student's instance; return how to reach it.
 * @param {import("./google/api.js").Google} google
 * @param {Ui} ui
 * @returns {Promise<Instance>}
 */
export async function setUp(google, ui) {
  const { version, project, billing } = await prepare(google, ui);
  const { projectId } = project;
  await track(ui, "apis", () => enableApis(google, projectId));
  const bucket = await track(ui, "bucket", () => ensureBucket(google, projectId));
  const builder = await track(ui, "builder", () => ensureBuilder(google, projectId));
  const deploy = { projectId, billing, bucket, version, builder, token: google.token };
  await track(ui, "deploy", () => runBuild(google, ui, deploy));
  const code = await track(ui, "finish", () => ownerCode(google, projectId));
  return { instance: serviceUrl(projectNumber(project)), code, projectId, version };
}

/**
 * The release to deploy, the project and its billing account id.
 * @param {import("./google/api.js").Google} google
 * @param {Ui} ui
 */
async function prepare(google, ui) {
  const version = await track(ui, "release", () => latestVersion(google.fetch), tagOf);
  const project = await track(ui, "project", () => projectFor(google), idOf);
  const { projectId } = project;
  const account = await track(ui, "billing", () => ensureBilling(google, ui, projectId), accountId);
  return { version, project, billing: accountId(account) };
}

/** @param {string} version */
const tagOf = (version) => `v${version}`;
/** @param {import("./steps/project.js").Project} project */
const idOf = (project) => project.projectId;

/** @param {import("./google/api.js").Google} google */
async function projectFor(google) {
  return (await findProject(google)) ?? createProject(google, newProjectId());
}

/**
 * @param {import("./google/api.js").Google} google
 * @param {Ui} ui
 * @param {import("./steps/build.js").Deploy} deploy
 */
async function runBuild(google, ui, deploy) {
  const build = await startBuild(google, deploy);
  ui.buildLogs(build.logUrl ?? "");
  const done = await waitForBuild(google, deploy.projectId, build);
  if (done.status !== "SUCCESS") {
    throw new Error(`The deploy ended with ${done.status}. The build log says why.`);
  }
}
