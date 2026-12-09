"""The browser extension, loaded unpacked in Chromium, paired by the setup page."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import TYPE_CHECKING

import pytest
from fake_cloud import INSTANCE, SETUP_PAGE, FakeCloud
from fake_extension import Instance, with_extension_id

if TYPE_CHECKING:
    from collections.abc import AsyncIterator

    from playwright._impl._api_structures import SetCookieParam
    from playwright.async_api import Page

playwright_api = pytest.importorskip("playwright.async_api")
EXTENSION = Path(__file__).parents[2] / "web" / "extension"
OLAT: SetCookieParam = {
    "name": "JSESSIONID",
    "value": "olat",
    "domain": "lms.uzh.ch",
    "path": "/",
    "secure": True,
}
EDU_ID: SetCookieParam = {
    "name": "idp",
    "value": "edu-id-secret",
    "domain": "login.eduid.ch",
    "path": "/",
    "secure": True,
}
PAIR = f"async () => (await import('./js/extension.js')).pairExtension('{INSTANCE}', 'code-1')"


@pytest.fixture
async def setup_tab(cloud: FakeCloud) -> AsyncIterator[tuple[Page, Instance]]:
    """The setup page in a browser with the extension and an OLAT session cookie."""
    instance = Instance()
    async with playwright_api.async_playwright() as p:
        # Chromium's new headless mode loads extensions; the default headless shell does not.
        context = await p.chromium.launch_persistent_context(
            "",
            channel="chromium",
            executable_path=os.environ.get("OLAT_MCP_CHROMIUM"),
            args=[f"--disable-extensions-except={EXTENSION}", f"--load-extension={EXTENSION}"],
        )
        await context.route(f"{SETUP_PAGE}**", cloud.site)
        await with_extension_id(context)
        await context.route(f"{INSTANCE}/session", instance.session)
        await context.add_cookies([OLAT, EDU_ID])
        page = await context.new_page()
        await page.goto(SETUP_PAGE)
        yield page, instance
        await context.close()


@pytest.mark.browser
async def test_pairing_connects_with_only_the_olat_cookie(setup_tab: tuple[Page, Instance]) -> None:
    page, instance = setup_tab
    assert await page.locator("#extension-installed").is_visible()
    answer = await page.evaluate(PAIR)
    assert answer["connected"] is True
    assert [c["name"] for c in instance.pushed[0]["cookies"]] == ["JSESSIONID"]
    assert "edu-id-secret" not in json.dumps(instance.pushed)


@pytest.mark.browser
async def test_olat_sign_in_reconnects_by_itself(setup_tab: tuple[Page, Instance]) -> None:
    page, instance = setup_tab
    await page.context.clear_cookies()
    answer = await page.evaluate(PAIR)
    assert answer["connected"] is False
    assert "Sign in to lms.uzh.ch" in answer["message"]
    await page.context.add_cookies([OLAT])
    await page.context.route("https://lms.uzh.ch/**", lambda r: r.fulfill(body="<p>OLAT</p>"))
    olat = await page.context.new_page()
    await olat.goto("https://lms.uzh.ch/auth/MyCoursesSite/0")
    for _ in range(20):
        if instance.pushed:
            break
        await olat.wait_for_timeout(100)
    assert instance.pushed[0]["cookies"][0]["value"] == "olat"
