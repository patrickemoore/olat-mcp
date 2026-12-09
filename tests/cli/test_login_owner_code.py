from __future__ import annotations

import getpass

import httpx
import pytest
import respx
from helpers import fake_sign_in

from olat_mcp.cli import login, owner_code
from olat_mcp.storage.memory import MemorySessionStore
from olat_mcp.storage.remote import WrongOwnerCodeError

URL = "https://olat-mcp-1.europe-west6.run.app"


def answers(monkeypatch: pytest.MonkeyPatch, *codes: str) -> list[str]:
    prompts: list[str] = []
    pending = list(codes)

    def ask(prompt: str) -> str:
        prompts.append(prompt)
        return pending.pop(0)

    monkeypatch.delenv(owner_code.ENV, raising=False)
    monkeypatch.setattr(owner_code, "from_gcloud", lambda _url: None)
    monkeypatch.setattr(getpass, "getpass", ask)
    return prompts


@respx.mock
def test_login_asks_again_for_a_wrong_code_without_signing_in_again(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    prompts = answers(monkeypatch, "bad", "good")
    fake_sign_in(monkeypatch)
    route = respx.post(URL + "/session").mock(
        side_effect=lambda request: httpx.Response(
            204 if request.headers["Authorization"] == "Bearer good" else 401
        )
    )
    respx.post(URL + "/pair").mock(return_value=httpx.Response(404))
    assert login.login(URL, 30) == 0
    assert prompts == [owner_code.PROMPT, owner_code.PROMPT]
    assert route.call_count == 2
    assert "owner code is wrong" in capsys.readouterr().err


@respx.mock
def test_logout_gives_up_after_three_wrong_codes(monkeypatch: pytest.MonkeyPatch) -> None:
    prompts = answers(monkeypatch, "a", "b", "c")
    respx.delete(URL + "/session").respond(401)
    with pytest.raises(WrongOwnerCodeError):
        login.logout(URL)
    assert len(prompts) == 3


def test_wrong_code_from_a_store_that_cannot_ask_again_is_raised() -> None:
    def fail(_store: object) -> None:
        msg = "nope"
        raise WrongOwnerCodeError(msg)

    with pytest.raises(WrongOwnerCodeError):
        login.with_retries(MemorySessionStore(), fail)
