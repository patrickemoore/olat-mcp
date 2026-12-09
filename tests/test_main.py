from __future__ import annotations

import pytest

from olat_mcp import __main__ as cli
from olat_mcp import __version__
from olat_mcp.cli import login


def test_version_flag(capsys: pytest.CaptureFixture[str]) -> None:
    assert cli.main(["--version"]) == 0
    assert capsys.readouterr().out == f"olat-mcp {__version__}\n"


def test_unknown_arguments_print_usage(capsys: pytest.CaptureFixture[str]) -> None:
    assert cli.main(["--nope"]) == 2
    assert "usage" in capsys.readouterr().err


def test_commands_reach_login(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[tuple[object, ...]] = []

    def record(name: str) -> object:
        def command(*args: object) -> int:
            calls.append((name, *args))
            return 0

        return command

    monkeypatch.setattr(login, "login", record("login"))
    monkeypatch.setattr(login, "logout", record("logout"))
    assert cli.main(["login", "--to", "https://x.run.app", "--timeout", "30"]) == 0
    assert cli.main(["logout"]) == 0
    assert calls == [("login", "https://x.run.app", 30.0), ("logout", None)]


def test_failures_are_one_line(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    def fail(_to: str | None) -> int:
        msg = "the browser window was closed"
        raise RuntimeError(msg)

    monkeypatch.setattr(login, "logout", fail)
    assert cli.main(["logout"]) == 1
    assert capsys.readouterr().err == "olat-mcp: the browser window was closed\n"


@pytest.mark.parametrize(
    ("exc", "message"),
    [
        (ModuleNotFoundError(name="playwright.async_api"), "'olat-mcp[login]'"),
        (ModuleNotFoundError(name="google"), "ModuleNotFoundError"),
        (ModuleNotFoundError("No module named x"), "No module"),
        (KeyError(), "KeyError"),
    ],
)
def test_explain(exc: Exception, message: str) -> None:
    assert message in cli.explain(exc)
