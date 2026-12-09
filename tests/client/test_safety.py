import pytest

from olat_mcp.client.ajax import command_redirect, event_request
from olat_mcp.client.errors import OlatError, ReadOnlyViolationError
from olat_mcp.client.events import ComponentEvent, FormEvent
from olat_mcp.client.safety import check_safe_get

FORM = '<form id="ofo_1" action="ACTION"><input name="_csrf" value="t"></form>'
DOWNLOAD = FormEvent("ofo_1", "u", "2", {"download": "1"})


@pytest.mark.parametrize(
    "url",
    [
        "/auth/RepositoryEntry/1/CourseNode/2",
        "https://lms.uzh.ch/m/abc/file.pdf",
        "/rss/personal/a/b/olat.rss",
        "/auth/MyCoursesSite/0?oow=1",
    ],
)
def test_safe_gets(url: str) -> None:
    assert check_safe_get(url).startswith("/")


@pytest.mark.parametrize(
    "url",
    [
        "/auth/1%3A1%3A123%3A2%3A0%3Acid%3Alogout/",
        "/auth/9:1:1:2:1/",
        "/dmz/",
        "/restapi/api/version",
        "https://evil.example/auth/RepositoryEntry/1",
    ],
)
def test_unsafe_gets(url: str) -> None:
    with pytest.raises(ReadOnlyViolationError):
        check_safe_get(url)


def test_command_redirect_absent() -> None:
    assert command_redirect({"cmds": [{"cmd": 5, "cda": {}}, {"cmd": 2}]}) is None


def test_form_event_request() -> None:
    action, data = event_request(FORM.replace("ACTION", "/auth/x/"), DOWNLOAD)
    assert action == "/auth/x/"
    assert data == {"_csrf": "t", "dispatchuri": "u", "dispatchevent": "2", "download": "1"}
    _, data = event_request("<form id='ofo_1' action='/auth/y/'></form>", DOWNLOAD)
    assert data["_csrf"] == ""


def test_event_request_refusals() -> None:
    with pytest.raises(ReadOnlyViolationError):
        event_request(FORM, FormEvent("ofo_1", "u", "2", {"delete": "1"}))
    with pytest.raises(OlatError, match="not found"):
        event_request(FORM, FormEvent("ofo_9", "u", "2", {"download": "1"}))
    with pytest.raises(ReadOnlyViolationError):
        event_request(FORM.replace("ACTION", "https://evil.example/"), DOWNLOAD)
    with pytest.raises(ReadOnlyViolationError):
        event_request("", ComponentEvent("/dmz/x", {"taid": "1"}))
