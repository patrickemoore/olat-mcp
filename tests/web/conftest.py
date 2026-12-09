"""A headless Chromium with the setup page, Google and GitHub faked by request routing."""

from __future__ import annotations

import os
from typing import TYPE_CHECKING

import pytest
from fake_cloud import SETUP_PAGE, FakeCloud

if TYPE_CHECKING:
    from collections.abc import AsyncIterator

    from playwright.async_api import Page

playwright_api = pytest.importorskip("playwright.async_api")


@pytest.fixture
def cloud() -> FakeCloud:
    """The fake Google Cloud the page talks to."""
    return FakeCloud()


@pytest.fixture
async def page(cloud: FakeCloud) -> AsyncIterator[Page]:
    """A browser tab whose network goes only to the fakes."""
    async with playwright_api.async_playwright() as p:
        # Lets a machine point at a Chromium installed outside Playwright's cache.
        browser = await p.chromium.launch(executable_path=os.environ.get("OLAT_MCP_CHROMIUM"))
        context = await browser.new_context()
        await context.route("**/*", lambda route: route.abort())
        await context.route(f"{SETUP_PAGE}**", cloud.site)
        await context.route("https://accounts.google.com/gsi/client", cloud.sign_in)
        for host in ("*.googleapis.com", "api.github.com", "*.run.app"):
            await context.route(f"https://{host}/**", cloud.api)
        yield await context.new_page()
        await browser.close()
