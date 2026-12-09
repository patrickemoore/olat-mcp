from __future__ import annotations

import sys

import pytest

from olat_mcp.cli.setup.runner import SetupError, SubprocessRunner, say


def test_captures_stdout_with_extra_env() -> None:
    code = "import os; print(os.environ['OLAT_X'])"
    assert SubprocessRunner().run([sys.executable, "-c", code], env={"OLAT_X": "hi"}) == "hi"


def test_streams_without_capture() -> None:
    assert SubprocessRunner().run([sys.executable, "-c", "pass"], capture=False) == ""


def test_failure_names_command_and_last_error_line() -> None:
    code = "import sys; sys.stderr.write('a\\nboom\\n'); sys.exit(3)"
    with pytest.raises(SetupError, match=r"failed: boom$"):
        SubprocessRunner().run([sys.executable, "-c", code])


def test_missing_program() -> None:
    with pytest.raises(SetupError, match="could not run"):
        SubprocessRunner().run(["/nonexistent/olat-tool"])


def test_which_and_say(capsys: pytest.CaptureFixture[str]) -> None:
    assert SubprocessRunner().which("olat-no-such-program") is None
    say("hello")
    assert capsys.readouterr().err == "hello\n"


def test_resolves_programs_on_path_like_gcloud_cmd(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("shutil.which", lambda name: sys.executable if name == "gcloud" else None)
    assert SubprocessRunner().run(["gcloud", "-c", "print('resolved')"]) == "resolved"
