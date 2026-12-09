"""Run external commands through one small interface that tests replace with a fake."""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
from typing import TYPE_CHECKING, Protocol

if TYPE_CHECKING:
    from collections.abc import Mapping, Sequence


class SetupError(Exception):
    """A setup step failed; the message says what to do."""


class Runner(Protocol):
    """Runs external commands."""

    def run(
        self, args: Sequence[str], *, env: Mapping[str, str] | None = None, capture: bool = True
    ) -> str:
        """Run ``args`` with ``env`` added; return stdout, or stream it if not ``capture``."""

    def which(self, name: str) -> str | None:
        """Return the path of the program ``name`` on PATH, or None."""


class SubprocessRunner:
    """Runs commands with :mod:`subprocess`."""

    def run(
        self, args: Sequence[str], *, env: Mapping[str, str] | None = None, capture: bool = True
    ) -> str:
        """Run ``args``; raise :class:`SetupError` if it fails."""
        full_env = {**os.environ, **env} if env else None
        # On Windows gcloud is gcloud.cmd, which only a PATHEXT-aware lookup finds.
        command = [shutil.which(args[0]) or args[0], *args[1:]]
        try:
            done = subprocess.run(  # noqa: S603 - the arguments come from this package
                command, env=full_env, capture_output=capture, text=True, check=False
            )
        except OSError as exc:
            msg = f"could not run {args[0]}: {exc}"
            raise SetupError(msg) from exc
        if done.returncode:
            detail = (done.stderr or "").strip().splitlines()[-1:]
            msg = f"`{' '.join(args[:4])}` failed" + "".join(f": {line}" for line in detail)
            raise SetupError(msg)
        return (done.stdout or "").strip()

    def which(self, name: str) -> str | None:
        """Return the path of the program ``name`` on PATH, or None."""
        return shutil.which(name)


def say(text: str) -> None:
    """Tell the user what is happening."""
    sys.stderr.write(text + "\n")
