from pathlib import Path

import pytest
from fake_olat import COURSE, FOLDER, FORUM

from e2e.conftest import SiteClient
from olat_mcp.client import NotFoundError, OlatError


def sheet_path(folder: Path) -> Path:
    return folder / "sheet 1.pdf"


async def test_list_folder(olat_site: SiteClient) -> None:
    _, client = olat_site
    root = await client.list_folder(COURSE, FOLDER)
    assert [(e.name, e.is_folder) for e in root] == [
        ("Slides", True), ("sheet 1.pdf", False), ("notes.txt", False)
    ]  # fmt: skip
    slides = await client.list_folder(COURSE, FOLDER, "Slides")
    assert [(e.name, e.size, e.created_by) for e in slides] == [
        ("intro.pdf", "40 bytes", "Example, Teacher")
    ]
    with pytest.raises(NotFoundError):
        await client.list_folder(COURSE, FORUM)


async def test_download(olat_site: SiteClient, tmp_path: Path) -> None:
    site, client = olat_site
    sheet = await client.download(COURSE, FOLDER, "sheet 1.pdf", tmp_path)
    assert sheet.read_bytes() == b"%PDF-1.4 example exercise sheet 1\n"
    intro = await client.download(COURSE, FOLDER, "/Slides/intro.pdf", tmp_path)
    assert intro == tmp_path / "intro.pdf"
    assert intro.read_bytes().startswith(b"%PDF-1.4 example introduction")
    assert ("GET", "/m/dl-intro/") in site.requests


async def test_download_too_large(olat_site: SiteClient, tmp_path: Path) -> None:
    site, client = olat_site
    with pytest.raises(OlatError, match="larger than 10 bytes"):
        await client.download(COURSE, FOLDER, "sheet 1.pdf", tmp_path, max_bytes=10)
    assert ("GET", "/m/dl-sheet1/") in site.requests
    assert not sheet_path(tmp_path).exists()
    with pytest.raises(NotFoundError):
        await client.download(COURSE, FOLDER, "notes.txt", tmp_path)
