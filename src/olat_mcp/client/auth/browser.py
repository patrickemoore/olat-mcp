"""The edu-ID sign-in in a real browser, keeping only the OLAT session.

The browser opens lms.uzh.ch in a fresh, throw-away profile. The student signs in with
edu-ID there, MFA included, so the password and codes never reach this program. Once OLAT
shows a signed-in page, the lms.uzh.ch cookies are copied out and the browser is closed,
taking every edu-ID cookie with it.
"""

from __future__ import annotations

import asyncio
from typing import TYPE_CHECKING, Protocol

from olat_mcp.client.base import COURSES_PATH
from olat_mcp.client.safety import BASE_URL
from olat_mcp.client.session import SessionState

if TYPE_CHECKING:
    from collections.abc import Sequence

    from playwright.async_api import Browser, BrowserType

START_URL = BASE_URL + COURSES_PATH
# Edge ships with Windows and Chrome is on most other machines, so usually nothing needs
# downloading. None is Playwright's own Chromium, the fallback.
BROWSER_CHANNELS: tuple[str | None, ...] = ("msedge", "chrome", None)
_SIGNED_IN_JS = "() => !!document.body && !document.body.classList.contains('o_dmz')"


class SignInError(Exception):
    """The sign-in did not produce a usable OLAT session."""


class _Page(Protocol):
    @property
    def url(self) -> str: ...

    async def evaluate(self, _expression: str, /) -> object: ...


class _Context(Protocol):
    @property
    def pages(self) -> Sequence[_Page]: ...


def is_olat_page(url: str) -> bool:
    """Whether ``url`` is a page inside OLAT's signed-in area."""
    return url.startswith(BASE_URL + "/auth/")


async def wait_until_signed_in(context: _Context, poll: float = 1.0) -> None:
    """Return once any tab in ``context`` shows a signed-in OLAT page; raise if all close."""
    while context.pages:
        for page in context.pages:
            if is_olat_page(page.url) and await _signed_in(page):
                return
        await asyncio.sleep(poll)
    msg = "the browser window was closed before sign-in finished"
    raise SignInError(msg)


async def _signed_in(page: _Page) -> bool:
    # The page may be navigating, or already closed; just look again on the next poll.
    try:
        return await page.evaluate(_SIGNED_IN_JS) is True
    except Exception:  # noqa: BLE001 - Playwright raises its own Error for both cases
        return False


async def launch(chromium: BrowserType) -> Browser:
    """Open a visible browser, preferring one that is already installed."""
    failures: list[str] = []
    for channel in BROWSER_CHANNELS:
        try:
            return await chromium.launch(channel=channel, headless=False)
        except Exception as exc:  # noqa: BLE001 - try the next browser
            failures.append(f"{channel or 'chromium'}: {str(exc).splitlines()[0]}")
    msg = "no browser found. Install one with `playwright install chromium`.\n"
    raise SignInError(msg + "\n".join(failures))


async def capture_session(wait_seconds: float) -> SessionState:
    """Let the student sign in and return the OLAT session, without anything from edu-ID."""
    from playwright.async_api import async_playwright  # noqa: PLC0415 - optional extra

    async with async_playwright() as playwright:
        browser = await launch(playwright.chromium)
        try:
            context = await browser.new_context()  # fresh profile, gone after close()
            await (await context.new_page()).goto(START_URL)
            async with asyncio.timeout(wait_seconds):
                await wait_until_signed_in(context)
            cookies = await context.cookies(BASE_URL)
        except TimeoutError:
            msg = f"not signed in after {wait_seconds:.0f} seconds"
            raise SignInError(msg) from None
        finally:
            await browser.close()
    return SessionState.from_browser_cookies([dict(c) for c in cookies])
