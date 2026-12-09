import pytest

from olat_mcp import __version__
from olat_mcp.__main__ import main


def test_version_flag(capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["--version"]) == 0
    assert capsys.readouterr().out == f"olat-mcp {__version__}\n"


def test_unknown_arguments_print_usage(capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["--nope"]) == 2
    assert "usage" in capsys.readouterr().err
