from __future__ import annotations

import webbrowser
from typing import TYPE_CHECKING

import respx

from olat_mcp.cli import login, owner_code
from olat_mcp.storage.remote import RemoteSessionStore

if TYPE_CHECKING:
    import pytest

URL = "https://olat-mcp-1.europe-west6.run.app"
LINK = URL + "/remember?ticket=t"


def opened(monkeypatch: pytest.MonkeyPatch, *, works: bool) -> list[str]:
    links: list[str] = []

    def open_link(url: str) -> bool:
        links.append(url)
        return works

    monkeypatch.setattr(webbrowser, "open", open_link)
    return links


@respx.mock
def test_opens_claude_in_a_remembered_browser(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    route = respx.post(URL + "/pair").respond(200, json={"url": LINK})
    links = opened(monkeypatch, works=True)
    login.open_claude(RemoteSessionStore(URL, "code-1"))
    assert route.calls.last.request.headers["Authorization"] == "Bearer code-1"
    assert links == [LINK]
    assert "click Add, then Connect" in capsys.readouterr().err


@respx.mock
def test_prints_the_link_without_a_browser(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    respx.post(URL + "/pair").respond(200, json={"url": LINK})
    opened(monkeypatch, works=False)
    login.open_claude(RemoteSessionStore(URL, "code-1"))
    assert LINK in capsys.readouterr().err


@respx.mock
def test_older_instances_without_pairing_are_fine(monkeypatch: pytest.MonkeyPatch) -> None:
    respx.post(URL + "/pair").respond(404)
    links = opened(monkeypatch, works=True)
    login.open_claude(RemoteSessionStore(URL, "code-1"))
    assert links == []


def test_the_code_can_ride_in_the_url(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv(owner_code.ENV, "from-env")
    assert owner_code.owner_code(URL + "#from-url") == "from-url"
    store, _ = login.open_store(URL + "#from-url")
    assert isinstance(store, RemoteSessionStore)
    assert (store.url, store.owner_code) == (URL, "from-url")
