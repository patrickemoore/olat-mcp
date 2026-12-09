from __future__ import annotations

import io
import tarfile
from typing import TYPE_CHECKING

import pytest
from setup_fakes import serve

from olat_mcp import __version__
from olat_mcp.cli.setup import infra
from olat_mcp.cli.setup.runner import SetupError

if TYPE_CHECKING:
    from pathlib import Path


def archive() -> bytes:
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode="w:gz") as tar:
        for name in ("r/infra/main.tf", "r/infra/../../evil.tf", "r/README.md", "r/infra"):
            info = tarfile.TarInfo(name)
            if name == "r/infra":
                info.type = tarfile.DIRTYPE
                tar.addfile(info)
                continue
            info.size = 2
            tar.addfile(info, io.BytesIO(b"x\n"))
    return buffer.getvalue()


def test_download_extracts_only_infra(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    serve(monkeypatch, {f"/refs/tags/v{__version__}.tar.gz": archive()})
    cache = tmp_path / "cache"
    (cache / "source" / "infra").mkdir(parents=True)
    (cache / "source" / "infra" / "stale.tf").touch()
    folder = infra.prepare(None, cache, "p1-tofu-state")
    assert folder == cache / "source" / "infra"
    assert sorted(p.name for p in folder.iterdir()) == ["backend_override.tf", "main.tf"]
    assert not (cache / "source" / "README.md").exists()
    assert not list(tmp_path.rglob("evil.tf"))


def test_local_infra_gets_backend_override(tmp_path: Path) -> None:
    (tmp_path / "main.tf").touch()
    infra.prepare(str(tmp_path), tmp_path / "cache", "p1-tofu-state")
    assert (tmp_path / "backend_override.tf").read_text() == (
        'terraform {\n  backend "gcs" {\n    bucket = "p1-tofu-state"\n'
        '    prefix = "olat-mcp"\n  }\n}\n'
    )


def test_wrong_infra_folder(tmp_path: Path) -> None:
    with pytest.raises(SetupError, match="--infra"):
        infra.prepare(str(tmp_path), tmp_path, "b")
