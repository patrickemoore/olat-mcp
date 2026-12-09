"""The closing message: one command to run on your own computer."""

from __future__ import annotations

import sys

TARBALL = "https://github.com/patrickemoore/olat-mcp/archive/refs/heads/main.tar.gz"
SETUP = f"uvx --from {TARBALL} olat-mcp setup"
LOGIN = (
    # A tarball, not git+: some laptops have no git, and older git cannot fetch this repository.
    # The owner code rides after "#", so the student never copies it on its own.
    f'uvx --from "olat-mcp[login] @ {TARBALL}" olat-mcp login --to "{{service_url}}#{{code}}"'
)
UV = (
    "  (No uv yet? macOS/Linux: curl -LsSf https://astral.sh/uv/install.sh | sh\n"
    '   Windows PowerShell: powershell -c "irm https://astral.sh/uv/install.ps1 | iex")'
)


def duration(seconds: float) -> str:
    """``seconds`` as ``3m 07s`` or ``42s``."""
    minutes, rest = divmod(round(seconds), 60)
    return f"{minutes}m {rest:02d}s" if minutes else f"{rest}s"


def text(outputs: dict[str, str], seconds: float) -> str:
    """The closing message for the deployment ``outputs``."""
    return f"""
Your olat-mcp instance is running at {outputs["service_url"]}

Last step: copy this one command into a terminal on your own computer and run it.
  {LOGIN.format(service_url=outputs["service_url"], code=outputs["owner_code"])}
{UV}
Sign in with edu-ID in the window that opens. Your browser then opens Claude: click
Add, then Connect. (The command holds your owner code: keep it private.)

Other MCP clients: {outputs["mcp_url"]}, owner code {outputs["owner_code"]}
Claude on another browser: {outputs["claude_connector_link"]}
To see all this again, run: {SETUP}

Setup took {duration(seconds)}.
"""


def show(outputs: dict[str, str], seconds: float) -> None:
    """Print the closing message."""
    sys.stdout.write(text(outputs, seconds))
