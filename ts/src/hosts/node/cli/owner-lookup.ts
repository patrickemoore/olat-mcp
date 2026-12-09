/**
 * Find the owner code for ``login --to``: the URL, the environment, then gcloud, then ask.
 *
 * ``olat-mcp setup`` prints the code once; it lives in the instance's Secret Manager. When
 * this computer has gcloud signed in to the student's account, the code is read from there.
 */
import type { CliDeps } from "./deps.ts";

export const ENV = "OLAT_MCP_OWNER_CODE";
export const PROMPT = "Owner code: ";
export const SECRET_NAME = "olat-mcp-owner-code";
const NO_PROJECT = "YOUR_PROJECT_ID";

/** The gcloud command that prints the owner code of the instance at ``url``. */
export function gcloudCommand(url: string): string[] {
  const project = /\/\/olat-mcp-(\d+)\./.exec(url)?.[1] ?? NO_PROJECT;
  return [
    "gcloud",
    "secrets",
    "versions",
    "access",
    "latest",
    `--secret=${SECRET_NAME}`,
    `--project=${project}`,
  ];
}

/** The owner code read with this computer's gcloud, or null. */
export async function fromGcloud(url: string, deps: CliDeps): Promise<string | null> {
  const [, ...args] = gcloudCommand(url);
  if (args.at(-1)?.endsWith(NO_PROJECT)) {
    return null;
  }
  // gcloud is a batch script on Windows, which only runs under its full name.
  return deps.run(deps.platform === "win32" ? "gcloud.cmd" : "gcloud", args);
}

/** Prompt for the owner code, saying where to find it. */
export function ask(url: string, deps: CliDeps): Promise<string> {
  deps.stderr(
    "Your owner code was printed by olat-mcp setup. To see it again, run this in\n" +
      `Google Cloud Shell (https://shell.cloud.google.com):\n  ${gcloudCommand(url).join(" ")}\n`,
  );
  return deps.ask(PROMPT);
}

/** The owner code: after ``#`` in ``url`` (as setup prints it), or found elsewhere. */
export async function ownerCode(url: string, deps: CliDeps): Promise<string> {
  const fragment = decodeURIComponent(new URL(url).hash.slice(1));
  return fragment || deps.env[ENV] || (await fromGcloud(url, deps)) || ask(url, deps);
}
