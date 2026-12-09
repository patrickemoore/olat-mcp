"""A headless Chromium with the setup page and a fake Worker; every other host is refused."""

from __future__ import annotations

import os
from typing import TYPE_CHECKING

import pytest

from web.fake_worker import SETUP_PAGE, WORKER, FakeWorker, site

if TYPE_CHECKING:
    from collections.abc import AsyncIterator

    from playwright.async_api import Page, Route

playwright_api = pytest.importorskip("playwright.async_api")


@pytest.fixture
def worker() -> FakeWorker:
    """The student's fresh Worker."""
    return FakeWorker()


@pytest.fixture
def elsewhere() -> list[str]:
    """Requests that went to any host but the setup page and the Worker."""
    return []


@pytest.fixture
async def page(worker: FakeWorker, elsewhere: list[str]) -> AsyncIterator[Page]:
    """A browser tab whose network goes only to the setup page and the fake Worker."""

    async def refuse(route: Route) -> None:
        elsewhere.append(route.request.url)
        await route.abort()

    async with playwright_api.async_playwright() as p:
        # Lets a machine point at a Chromium installed outside Playwright's cache.
        browser = await p.chromium.launch(executable_path=os.environ.get("OLAT_MCP_CHROMIUM"))
        context = await browser.new_context()
        await context.route("**/*", refuse)
        await context.route(f"{SETUP_PAGE}**", site)
        await context.route(f"{WORKER}/**", worker.route)
        yield await context.new_page()
        await browser.close()
