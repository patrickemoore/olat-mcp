/** Settings shared by the setup page's modules. None of them is a secret. */

/** OAuth client of the setup page; Google shows its consent screen for it. */
export const GOOGLE_CLIENT_ID = "";

/** The only scope the Cloud APIs below accept for creating and deploying resources. */
export const SCOPE = "https://www.googleapis.com/auth/cloud-platform";

export const REPOSITORY = "patrickemoore/olat-mcp";
export const REGION = "europe-west6";
export const PROJECT_PREFIX = "olat-mcp-";
export const SERVICE = "olat-mcp";

/** Same pin and checksum as `olat-mcp setup` (src/olat_mcp/cli/setup/tofu.py). */
export const TOFU_VERSION = "1.13.11";

/** APIs needed before OpenTofu can enable the rest; Cloud Build and IAM run it. */
export const BOOTSTRAP_APIS = [
  "cloudresourcemanager.googleapis.com",
  "serviceusage.googleapis.com",
  "storage.googleapis.com",
  "iam.googleapis.com",
  "cloudbuild.googleapis.com",
  "logging.googleapis.com",
  "secretmanager.googleapis.com",
];

/** Chrome Web Store and Edge Add-ons ids of the extension, and the unpacked dev build's id. */
/** @type {readonly string[]} */
export const EXTENSION_IDS = [];

export const EXTENSION_LINKS = {
  chrome: "",
  edge: "",
  github: `https://github.com/${REPOSITORY}/tree/main/web/extension`,
};
