"""Find the owner code for ``login --to``: environment, then gcloud, then ask.

``olat-mcp setup`` prints the code once; it lives in the instance's Secret Manager. When this
computer has gcloud signed in to the student's account, the code is read from there.
"""

from __future__ import annotations

import getpass
import os
import re
import shutil
import subprocess
import sys
from urllib.parse import urlsplit

ENV = "OLAT_MCP_OWNER_CODE"
PROMPT = "Owner code: "
SECRET_NAME = "olat-mcp-owner-code"  # noqa: S105 - the secret's name, not its value


def where(url: str) -> list[str]:
    """The gcloud command that prints the owner code of the instance at ``url``."""
    found = re.search(r"//olat-mcp-(\d+)\.", url)
    project = found.group(1) if found else "YOUR_PROJECT_ID"
    return ["gcloud", "secrets", "versions", "access", "latest", f"--secret={SECRET_NAME}",
            f"--project={project}"]  # fmt: skip


def from_gcloud(url: str) -> str | None:
    """The owner code read with this computer's gcloud, or ``None``."""
    gcloud = shutil.which("gcloud")
    if not gcloud or "YOUR_PROJECT_ID" in where(url)[-1]:
        return None
    try:
        done = subprocess.run(  # noqa: S603 - fixed arguments, no shell
            [gcloud, *where(url)[1:]], capture_output=True, text=True, timeout=60, check=False
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    return done.stdout.strip() or None if done.returncode == 0 else None


def ask(url: str) -> str:
    """Prompt for the owner code, saying where to find it."""
    sys.stderr.write(
        "Your owner code was printed by olat-mcp setup. To see it again, run this in\n"
        f"Google Cloud Shell (https://shell.cloud.google.com):\n  {' '.join(where(url))}\n"
    )
    return getpass.getpass(PROMPT)


def owner_code(url: str) -> str:
    """The owner code: after ``#`` in ``url`` (as setup prints it), or found elsewhere."""
    return urlsplit(url).fragment or os.environ.get(ENV) or from_gcloud(url) or ask(url)
