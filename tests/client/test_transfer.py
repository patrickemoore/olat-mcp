import pytest

from olat_mcp.client.documents.api import download_event
from olat_mcp.client.transfer import attachment_name


@pytest.mark.parametrize(
    ("header", "name"),
    [
        ("attachment; filename*=UTF-8''Unit%C3%A0%201.pdf", "Unità 1.pdf"),
        ('attachment; filename="notes.txt"', "notes.txt"),
        ("attachment; filename=plain.csv; size=3", "plain.csv"),
        ("inline", None),
    ],
)
def test_attachment_name(header: str, name: str | None) -> None:
    assert attachment_name(header) == name


def test_download_event_ignores_other_buttons() -> None:
    other = "<a onclick=\"o_XHREvent('/auth/1/',true,true,'cid','run.download2')\">x</a>"
    assert download_event(other) is None
    assert download_event("<p>no buttons</p>") is None
