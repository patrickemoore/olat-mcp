"""read_file on a document node (one file on its own in the menu), against the fake site."""

import pytest
from fake_olat import COURSE, DOCUMENT, FOLDER, VOCAB, FakeOlat
from fastmcp.exceptions import ToolError

from e2e.conftest import McpClient, SiteClient, call
from olat_mcp.client import NotFoundError, OlatError, node_url


async def test_read_document_uses_the_download_button(olat_site: SiteClient) -> None:
    site, client = olat_site
    assert await client.read_document(COURSE, DOCUMENT) == ("Liste vocabolario.xlsx", VOCAB)
    assert ("POST", "/auth/1:2:6:doc:1/") in site.requests
    with pytest.raises(NotFoundError, match=f"node {FOLDER} is not a document"):
        await client.read_document(COURSE, FOLDER)


async def test_read_file_reads_a_document_node(mcp: McpClient, site: FakeOlat) -> None:
    text = await call(mcp, "read_file", course=COURSE, node=DOCUMENT)
    assert text == {
        "name": "Liste vocabolario.xlsx",
        "url": node_url(COURSE, DOCUMENT),
        "part": 1,
        "parts": 1,
        "text": "## Sheet 1\n\ncasa\thouse\ngatto\tcat\nUnità\t1",
    }
    assert site.unexpected == []


async def test_read_file_without_path_on_a_folder(mcp: McpClient) -> None:
    with pytest.raises(ToolError, match="is not a document or offers no download"):
        await call(mcp, "read_file", course=COURSE, node=FOLDER)


async def test_read_document_without_a_download_link(
    olat_site: SiteClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    _, client = olat_site
    monkeypatch.setattr("olat_mcp.client.documents.api.command_redirect", lambda _: None)
    with pytest.raises(OlatError, match="did not hand out a download link"):
        await client.read_document(COURSE, DOCUMENT)
