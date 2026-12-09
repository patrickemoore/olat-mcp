"""Get the OpenTofu configuration and point its state at the project's bucket."""

from __future__ import annotations

import io
import shutil
import tarfile
from pathlib import Path

from olat_mcp.cli.setup.net import fetch
from olat_mcp.cli.setup.runner import SetupError, say

ARCHIVE = "https://github.com/patrickemoore/olat-mcp/archive/refs/heads/main.tar.gz"
OVERRIDE = """terraform {{
  backend "gcs" {{
    bucket = "{bucket}"
    prefix = "olat-mcp"
  }}
}}
"""


def prepare(infra: str | None, cache: Path, bucket: str) -> Path:
    """Return the configuration folder (``infra``, else a fresh download) with its backend set."""
    folder = Path(infra) if infra else download(cache)
    if not (folder / "main.tf").is_file():
        msg = f"{folder} has no main.tf; pass --infra with the repository's infra folder"
        raise SetupError(msg)
    (folder / "backend_override.tf").write_text(OVERRIDE.format(bucket=bucket), encoding="utf-8")
    return folder


def download(cache: Path) -> Path:
    """Download the main branch and extract only its ``infra`` folder into ``cache``."""
    say("Downloading the deployment configuration...")
    data = fetch(ARCHIVE)
    target = cache / "source"
    shutil.rmtree(target, ignore_errors=True)
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as tar:
        members = [member for member in tar.getmembers() if _wanted(member.name)]
        for member in members:
            member.name = member.name.split("/", 1)[1]
        tar.extractall(target, members=members, filter="data")
    return target / "infra"


def _wanted(name: str) -> bool:
    parts = name.split("/")
    return len(parts) > 2 and parts[1] == "infra" and ".." not in parts  # noqa: PLR2004
