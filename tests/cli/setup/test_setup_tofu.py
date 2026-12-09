from __future__ import annotations

import hashlib
import io
import platform
import zipfile
from typing import TYPE_CHECKING

import pytest
from setup_fakes import FakeRunner, serve

from olat_mcp.cli.setup import tofu
from olat_mcp.cli.setup.runner import SetupError

if TYPE_CHECKING:
    from pathlib import Path

V = tofu.TOFU_VERSION
ZIP_NAME = f"tofu_{V}_linux_amd64.zip"


def as_linux(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(platform, "system", lambda: "Linux")
    monkeypatch.setattr(platform, "machine", lambda: "x86_64")


def release(digest: str | None = None) -> dict[str, bytes]:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("tofu", "#!/bin/sh\n")
        archive.writestr("README.md", "x")
    data = buffer.getvalue()
    sums = f"{digest or hashlib.sha256(data).hexdigest()}  {ZIP_NAME}\nzz  other.zip\n"
    return {ZIP_NAME: data, f"tofu_{V}_SHA256SUMS": sums.encode()}


@pytest.mark.parametrize("version", ["1.11.0", "1.12.0-rc1"])
def test_recent_tofu_on_path(version: str, tmp_path: Path) -> None:
    answer = f'{{"terraform_version": "{version}"}}'
    runner = FakeRunner({"/bin/tofu version -json": answer}, {"tofu"})
    assert tofu.find(runner, tmp_path) == "/bin/tofu"


def test_old_tofu_is_replaced(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    as_linux(monkeypatch)
    fetched = serve(monkeypatch, release())
    runner = FakeRunner({"/bin/tofu version": '{"terraform_version": "1.10.9-beta"}'}, {"tofu"})
    binary = tmp_path / f"tofu-{V}" / "tofu"
    assert tofu.find(runner, tmp_path) == str(binary)
    assert binary.read_text() == "#!/bin/sh\n"
    assert binary.stat().st_mode & 0o111
    assert not (binary.parent / "README.md").exists()
    assert fetched[0] == f"{tofu.RELEASES}/v{V}/{ZIP_NAME}"
    assert tofu.find(FakeRunner(), tmp_path) == str(binary)  # cached: no second download
    assert len(fetched) == 2


def test_unreadable_version_downloads(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    as_linux(monkeypatch)
    serve(monkeypatch, release())
    runner = FakeRunner({"/bin/tofu version": "FAIL"}, {"tofu"})
    assert tofu.find(runner, tmp_path).endswith("/tofu")


def test_checksum_mismatch(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    as_linux(monkeypatch)
    serve(monkeypatch, release("0" * 64))
    with pytest.raises(SetupError, match="checksum"):
        tofu.download(V, tmp_path)
    assert not (tmp_path / f"tofu-{V}" / "tofu").exists()


def test_unknown_architecture(monkeypatch: pytest.MonkeyPatch) -> None:
    as_linux(monkeypatch)
    monkeypatch.setattr(platform, "machine", lambda: "riscv64")
    with pytest.raises(SetupError, match="riscv64"):
        tofu.platform_name()


def test_windows_name(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    as_linux(monkeypatch)
    monkeypatch.setattr(platform, "system", lambda: "Windows")
    (tmp_path / "tofu-9.9.9").mkdir()
    (tmp_path / "tofu-9.9.9" / "tofu.exe").touch()
    assert tofu.download("9.9.9", tmp_path).name == "tofu.exe"
    assert tofu.platform_name() == "windows_amd64"
