"""Find OpenTofu on PATH, or download a pinned, checksum-verified release."""

from __future__ import annotations

import hashlib
import io
import json
import platform
import zipfile
from typing import TYPE_CHECKING

from olat_mcp.cli.setup.net import fetch
from olat_mcp.cli.setup.runner import SetupError, say

if TYPE_CHECKING:
    from pathlib import Path

    from olat_mcp.cli.setup.runner import Runner

TOFU_VERSION = "1.13.11"
MIN_VERSION = (1, 11)
RELEASES = "https://github.com/opentofu/opentofu/releases/download"
ARCHES = {"x86_64": "amd64", "amd64": "amd64", "aarch64": "arm64", "arm64": "arm64"}


def find(runner: Runner, cache: Path) -> str:
    """Return the path of a tofu binary of at least :data:`MIN_VERSION`."""
    on_path = runner.which("tofu")
    if on_path and _version(runner, on_path) >= MIN_VERSION:
        return on_path
    return str(download(TOFU_VERSION, cache))


def _version(runner: Runner, tofu: str) -> tuple[int, ...]:
    try:
        raw = str(json.loads(runner.run([tofu, "version", "-json"]))["terraform_version"])
    except (SetupError, ValueError, KeyError, TypeError):
        return (0,)
    return tuple(
        int(part) for part in raw.split("-", maxsplit=1)[0].split(".")[:2] if part.isdigit()
    )


def platform_name() -> str:
    """This computer's OpenTofu release name, such as ``linux_amd64``."""
    arch = ARCHES.get(platform.machine().lower())
    if arch is None:
        msg = f"no OpenTofu download for {platform.machine()}; install tofu 1.11+ yourself"
        raise SetupError(msg)
    return f"{platform.system().lower()}_{arch}"


def download(version: str, cache: Path) -> Path:
    """Download and verify OpenTofu ``version`` into ``cache`` unless it is already there."""
    folder = cache / f"tofu-{version}"
    binary = folder / ("tofu.exe" if platform.system() == "Windows" else "tofu")
    if binary.exists():
        return binary
    name = f"tofu_{version}_{platform_name()}.zip"
    say(f"Downloading OpenTofu {version}...")
    data = fetch(f"{RELEASES}/v{version}/{name}")
    verify(data, name, fetch(f"{RELEASES}/v{version}/tofu_{version}_SHA256SUMS").decode())
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        archive.extract(binary.name, folder)
    binary.chmod(0o755)
    return binary


def verify(data: bytes, name: str, sums: str) -> None:
    """Raise :class:`SetupError` unless ``data`` matches ``name``'s line in ``sums``."""
    expected = {
        parts[1].lstrip("*"): parts[0]
        for line in sums.splitlines()
        if len(parts := line.split()) == 2  # noqa: PLR2004 - "hash  name"
    }
    if hashlib.sha256(data).hexdigest() != expected.get(name):
        msg = f"the OpenTofu download {name} failed its checksum; run setup again"
        raise SetupError(msg)
