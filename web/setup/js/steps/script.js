/**
 * The shell script Cloud Build runs: the release's own OpenTofu configuration, applied the way
 * `olat-mcp setup` applies it, so the page and the CLI deploy exactly the same thing.
 */

import { REPOSITORY, TOFU_VERSION } from "../config.js";

const TOFU = `tofu_${TOFU_VERSION}_linux_amd64.zip`;
const RELEASES = `https://github.com/opentofu/opentofu/releases/download/v${TOFU_VERSION}`;

// Values arrive as environment variables, never pasted into the script text.
export const SCRIPT = `set -eu
wget -qO source.tgz "https://github.com/${REPOSITORY}/archive/refs/tags/v$VERSION.tar.gz"
mkdir source && tar xzf source.tgz -C source
cd source/*/infra
wget -q "${RELEASES}/${TOFU}" "${RELEASES}/tofu_${TOFU_VERSION}_SHA256SUMS"
grep " ${TOFU}$" "tofu_${TOFU_VERSION}_SHA256SUMS" | sha256sum -c -
unzip -q "${TOFU}" tofu
printf 'terraform {\\n  backend "gcs" {\\n    bucket = "%s"\\n    prefix = "olat-mcp"\\n  }\\n}\\n' "$BUCKET" > backend_override.tf
./tofu init -input=false -reconfigure
apply() {
  ./tofu apply -auto-approve -input=false -var "project_id=$PROJECT" \\
    -var "billing_account=$BILLING" -var "image=${REPOSITORY}:$VERSION"
}
# A fresh project often fails its first apply while Google switches APIs on.
apply || { echo "Retrying in 60s..."; sleep 60; apply; }
`;

/**
 * ``SCRIPT`` with every ``$`` doubled, which is how a build step's arguments keep a literal
 * ``$`` away from Cloud Build's own substitutions.
 */
export function escaped() {
  return SCRIPT.replaceAll("$", "$$$$");
}
