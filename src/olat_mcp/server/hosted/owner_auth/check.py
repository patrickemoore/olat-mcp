"""The owner-code check, with a delay and a lockout against guessing."""

from __future__ import annotations

import asyncio
import hmac
import time
from enum import Enum
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from collections.abc import Callable

MAX_FAILURES = 10
WINDOW = 15 * 60  # seconds: failures counted over this span, and the lockout length


class Verdict(Enum):
    """Outcome of one owner-code attempt."""

    OK = "ok"
    WRONG = "wrong"
    LOCKED = "locked"


class OwnerCheck:
    """Compares owner codes and counts failures, shared by every route that asks for one.

    The delay slows a single guesser; the lockout caps parallel ones at ``MAX_FAILURES``
    per ``WINDOW``. State is in memory, which holds because the service runs one instance.
    """

    def __init__(
        self,
        owner_code: str,
        *,
        delay: float = 1.0,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        """Accept ``owner_code``; wait ``delay`` seconds after each wrong one."""
        self._code = owner_code.encode()
        self._delay = delay
        self._clock = clock
        self._failures: list[float] = []
        self._locked_until = 0.0

    async def check(self, given: str) -> Verdict:
        """Judge one attempt; while locked out, every attempt is refused unchecked."""
        now = self._clock()
        if now < self._locked_until:
            return Verdict.LOCKED
        if hmac.compare_digest(given.encode(), self._code):
            return Verdict.OK
        # Count the failure before awaiting, so parallel guesses can't all be compared
        # while the earlier ones are still sleeping.
        self._failures = [t for t in self._failures if now - t < WINDOW] + [now]
        if len(self._failures) >= MAX_FAILURES:
            self._locked_until = now + WINDOW
            self._failures = []
        await asyncio.sleep(self._delay)
        return Verdict.WRONG
