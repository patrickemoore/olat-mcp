"""Download the pinned OpenTofu for this OS the way setup does, and run it.

CI runs this on Linux, macOS and Windows, so the download, checksum and unpacking are
checked against the real release on every platform students use.
"""

import subprocess
import tempfile
from pathlib import Path

from olat_mcp.cli.setup import tofu


def main() -> None:
    """Fetch and verify tofu into a temporary folder, then print its version."""
    with tempfile.TemporaryDirectory() as cache:
        binary = tofu.download(tofu.TOFU_VERSION, Path(cache))
        subprocess.run([str(binary), "version"], check=True)  # noqa: S603 - our own download


if __name__ == "__main__":
    main()
