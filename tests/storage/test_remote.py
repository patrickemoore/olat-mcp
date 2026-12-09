from __future__ import annotations

import httpx
import pytest
import respx

from olat_mcp.client.session import Cookie, SessionState
from olat_mcp.storage.remote import RemoteSessionStore, WrongOwnerCodeError, service_url

URL = "https://olat-mcp-1.europe-west6.run.app"
STATE = SessionState([Cookie("JSESSIONID", "abc")], window_id="7")


@pytest.mark.parametrize("raw", [URL, URL + "/", URL + "/mcp", URL + "/mcp/", f" {URL}/mcp?x=1#y "])
def test_service_url_is_normalised(raw: str) -> None:
    assert service_url(raw) == URL


def test_service_url_allows_plain_http_only_locally() -> None:
    assert service_url("http://localhost:8080/") == "http://localhost:8080"
    assert service_url("http://127.0.0.1:8080/mcp") == "http://127.0.0.1:8080"
    for bad in ["http://olat-mcp.run.app", "ftp://localhost", "olat-mcp.run.app"]:
        with pytest.raises(ValueError, match="https://"):
            service_url(bad)


@respx.mock
def test_save_posts_the_session_with_the_owner_code() -> None:
    route = respx.post(URL + "/session").respond(204)
    RemoteSessionStore(URL, "code-1").save(STATE)
    request = route.calls.last.request
    assert request.headers["Authorization"] == "Bearer code-1"
    assert request.headers["Content-Type"] == "application/json"
    assert request.content.decode() == STATE.to_json()


@respx.mock
def test_clear_deletes_the_session() -> None:
    route = respx.delete(URL + "/session").respond(204)
    RemoteSessionStore(URL, "code-1").clear()
    assert route.calls.last.request.headers["Authorization"] == "Bearer code-1"


@pytest.mark.parametrize(
    ("status", "error", "message"),
    [
        (401, WrongOwnerCodeError, "owner code"),
        (429, RuntimeError, "15 minutes"),
        (400, RuntimeError, "HTTP 400 to POST /session"),
    ],
)
@respx.mock
def test_errors(status: int, error: type[Exception], message: str) -> None:
    respx.post(URL + "/session").respond(status)
    with pytest.raises(error, match=message):
        RemoteSessionStore(URL, "c").save(STATE)


@respx.mock
def test_unreachable_instance() -> None:
    respx.delete(URL + "/session").mock(side_effect=httpx.ConnectError("no route"))
    with pytest.raises(RuntimeError, match=f"could not reach {URL}: no route"):
        RemoteSessionStore(URL, "c").clear()


def test_load_is_not_possible() -> None:
    with pytest.raises(NotImplementedError):
        RemoteSessionStore(URL, "c").load()
