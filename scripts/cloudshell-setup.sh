#!/usr/bin/env bash
# Entry point for the "Open in Cloud Shell" button: gets uv, then hands over to
# the setup wizard, which creates the project and deploys infra/.
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if ! command -v uv >/dev/null 2>&1; then
  # A fixed release, so the installer that runs is always the same one.
  curl -LsSf https://github.com/astral-sh/uv/releases/download/0.13.13/uv-installer.sh | sh
  # The installer puts uv in ~/.local/bin and writes an env file that adds it to
  # PATH; the current shell has not picked that up yet.
  # shellcheck source=/dev/null
  . "${XDG_BIN_HOME:-$HOME/.local/bin}/env"
fi

cd "$REPO"
exec uv run --no-dev olat-mcp setup --infra "$REPO/infra" "$@"
