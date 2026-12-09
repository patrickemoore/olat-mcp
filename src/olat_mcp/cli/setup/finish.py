"""The closing message: the owner code and the two steps left."""

from __future__ import annotations

import sys

TARBALL = "https://github.com/patrickemoore/olat-mcp/archive/refs/heads/main.tar.gz"
SETUP = f"uvx --from {TARBALL} olat-mcp setup"
LOGIN = (
    # A tarball, not git+: some laptops have no git, and older git cannot fetch this repository.
    f'uvx --from "olat-mcp[login] @ {TARBALL}" olat-mcp login --to {{service_url}}'
)


def duration(seconds: float) -> str:
    """``seconds`` as ``3m 07s`` or ``42s``."""
    minutes, rest = divmod(round(seconds), 60)
    return f"{minutes}m {rest:02d}s" if minutes else f"{rest}s"


def text(outputs: dict[str, str], seconds: float) -> str:
    """The closing message for the deployment ``outputs``."""
    return f"""
Your olat-mcp instance is running at {outputs["service_url"]}

Your owner code: {outputs["owner_code"]}
(keep it private; you need it twice below. To see it again, re-run: {SETUP})

Step A, on your own computer (needs uv, https://docs.astral.sh/uv/):
  {LOGIN.format(service_url=outputs["service_url"])}
  Paste the owner code, then sign in with edu-ID in the browser that opens.

Step B: open this link, click Add, then Connect, and enter the owner code:
  {outputs["claude_connector_link"]}

Other MCP clients: {outputs["mcp_url"]}

Setup took {duration(seconds)}.
"""


def show(outputs: dict[str, str], seconds: float) -> None:
    """Print the closing message."""
    sys.stdout.write(text(outputs, seconds))
