"""Stand-ins for the parts of Playwright that the sign-in uses."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any, Self

from playwright import async_api

if TYPE_CHECKING:
    from collections.abc import Sequence

    import pytest


class FakePage:
    def __init__(self, url: str, *, result: object = True) -> None:
        self.url = url
        self.result = result
        self.visited: list[str] = []

    async def evaluate(self, _expression: str) -> object:
        if isinstance(self.result, Exception):
            raise self.result
        return self.result

    async def goto(self, url: str) -> None:
        self.visited.append(url)


class FakeContext:
    def __init__(self, pages: Sequence[FakePage], cookies: list[dict[str, Any]]) -> None:
        self.pages = list(pages)
        self._cookies = cookies
        self.asked_for: str | None = None

    async def new_page(self) -> FakePage:
        return self.pages[0]

    async def cookies(self, url: str) -> list[dict[str, Any]]:
        self.asked_for = url
        return self._cookies


class FakeBrowser:
    def __init__(self, context: FakeContext) -> None:
        self.context = context
        self.closed = False

    async def new_context(self) -> FakeContext:
        return self.context

    async def close(self) -> None:
        self.closed = True


class FakeChromium:
    def __init__(self, browser: FakeBrowser, missing: set[str | None]) -> None:
        self.browser = browser
        self.missing = missing
        self.tried: list[str | None] = []

    async def launch(self, *, channel: str | None, headless: bool) -> FakeBrowser:
        assert headless is False
        self.tried.append(channel)
        if channel in self.missing:
            msg = f"{channel} is not installed\nlong details"
            raise RuntimeError(msg)
        return self.browser


class FakePlaywright:
    def __init__(self, chromium: FakeChromium) -> None:
        self.chromium = chromium

    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(self, *_: object) -> None:
        pass


def install(
    monkeypatch: pytest.MonkeyPatch, page: FakePage, cookies: list[dict[str, Any]]
) -> FakeBrowser:
    """Make ``async_playwright()`` return a browser with one tab, ``page``."""
    browser = FakeBrowser(FakeContext([page], cookies))
    chromium = FakeChromium(browser, missing=set())
    monkeypatch.setattr(async_api, "async_playwright", lambda: FakePlaywright(chromium))
    return browser


def cookie(name: str, domain: str) -> dict[str, Any]:
    return {"name": name, "value": "v-" + name, "domain": domain, "path": "/"}
