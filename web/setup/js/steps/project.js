/** Find the student's olat-mcp project, or create one. */

import { PROJECT_PREFIX } from "../config.js";

const CRM = "https://cloudresourcemanager.googleapis.com/v3";

/** @typedef {{ projectId: string, name: string, createTime?: string }} Project */

/**
 * The newest active project whose id starts with ``olat-mcp-``, if any.
 * @param {import("../google/api.js").Google} google
 * @returns {Promise<Project | undefined>}
 */
export async function findProject(google) {
  const query = encodeURIComponent("state:ACTIVE");
  const data = await google.call("GET", `${CRM}/projects:search?query=${query}&pageSize=500`);
  /** @type {Project[]} */
  const projects = data.projects ?? [];
  const ours = projects.filter((p) => p.projectId.startsWith(PROJECT_PREFIX));
  ours.sort((a, b) => (b.createTime ?? "").localeCompare(a.createTime ?? ""));
  return ours[0];
}

/**
 * Create a project called olat-mcp and wait until it exists.
 * @param {import("../google/api.js").Google} google
 * @param {string} projectId
 * @returns {Promise<Project>}
 */
export async function createProject(google, projectId) {
  const body = { projectId, displayName: "olat-mcp" };
  const operation = await google.call("POST", `${CRM}/projects`, body);
  return google.finish(CRM, operation);
}

/**
 * A fresh project id: ``olat-mcp-`` and six random letters or digits, like the CLI's.
 * @param {(n: number) => number} [random] returns an integer in [0, n)
 */
export function newProjectId(random = secureRandom) {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[random(alphabet.length)];
  }
  return PROJECT_PREFIX + suffix;
}

/** @param {Project} project */
export function projectNumber(project) {
  return project.name.replace("projects/", "");
}

/** @param {number} n */
function secureRandom(n) {
  const [value = 0] = crypto.getRandomValues(new Uint32Array(1));
  return value % n;
}
