from pathlib import Path

import pytest
from helpers import Mocked, commands, course_page, fixture

from olat_mcp.client import NotFoundError, OlatError, ReadOnlyViolationError

FOLDER = "/auth/RepositoryEntry/1001/CourseNode/13"
POST = "/auth/1%3A2%3A4%3Aofo_200%3Afid/"


async def test_list_folder(olat: Mocked) -> None:
    client, router = olat
    page = course_page(fixture("folder.html"))
    route = router.get(f"{FOLDER}/path%3D~~Slides/0").respond(text=page)
    entries = await client.list_folder("1001", "13", "Slides")
    assert [e.name for e in entries] == ["Slides", "sheet 1.pdf", "notes.txt"]
    assert route.called
    router.get("/auth/RepositoryEntry/1001/CourseNode/14").respond(text=course_page("<p>x</p>"))
    with pytest.raises(NotFoundError):
        await client.list_folder("1001", "14")


async def test_download(olat: Mocked, tmp_path: Path) -> None:
    client, router = olat
    router.get(FOLDER).respond(text=course_page(fixture("folder.html")))
    post = router.post(POST).mock(return_value=commands(redirect="/m/dl1/"))
    router.get("/m/dl1/").respond(content=b"x" * 10)
    out = await client.download("1001", "13", "/sheet 1.pdf", tmp_path)
    assert out == tmp_path / "sheet 1.pdf"
    assert out.read_bytes() == b"x" * 10
    assert "download=1" in post.calls[0].request.content.decode()
    with pytest.raises(OlatError, match="larger"):
        await client.download("1001", "13", "sheet 1.pdf", tmp_path, max_bytes=5)
    assert out.read_bytes() == b"x" * 10  # a failed download leaves the earlier copy alone


async def test_download_refusals(olat: Mocked, tmp_path: Path) -> None:
    client, router = olat
    router.get(FOLDER).respond(text=course_page(fixture("folder.html")))
    post = router.post(POST).mock(return_value=commands())
    for missing in ("nope.pdf", "notes.txt", "Slides"):
        with pytest.raises(NotFoundError):
            await client.download("1001", "13", missing, tmp_path)
    with pytest.raises(OlatError, match="download link"):
        await client.download("1001", "13", "sheet 1.pdf", tmp_path)
    post.mock(return_value=commands(redirect="https://evil.example/m/x"))
    with pytest.raises(ReadOnlyViolationError):
        await client.download("1001", "13", "sheet 1.pdf", tmp_path)
