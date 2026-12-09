"""The browser extension, loaded unpacked in Chromium, paired by the setup page with a Worker."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import TYPE_CHECKING

import pytest

from web.fake_worker import OWNER, SETUP_PAGE, WORKER, FakeWorker, site, with_extension_id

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


@pytest.fixture
async def setup_tab(worker: FakeWorker) -> AsyncIterator[Page]:
    """The setup page in a browser with the extension and an OLAT session cookie."""
    async with playwright_api.async_playwright() as p:
        # Chromium's new headless mode loads extensions; the default headless shell does not.
        context = await p.chromium.launch_persistent_context(
            "",
            channel="chromium",
            executable_path=os.environ.get("OLAT_MCP_CHROMIUM"),
            args=[f"--disable-extensions-except={EXTENSION}", f"--load-extension={EXTENSION}"],
        )
        await context.route(f"{SETUP_PAGE}**", site)
        await with_extension_id(context)
        await context.route(f"{WORKER}/**", worker.route)
        await context.add_cookies([OLAT, EDU_ID])
        page = await context.new_page()
        await page.goto(SETUP_PAGE)
        yield page
        await context.close()


async def pair(page: Page) -> str:
    """Connect the Worker in the page; return what the page says about the extension."""
    await page.fill("#worker-url", WORKER)
    await page.click("#connect")
    status = page.locator("#extension-status")
    await status.filter(has_not_text="Connecting").wait_for()
    return await status.text_content() or ""


@pytest.mark.browser
async def test_pairing_pushes_only_the_olat_cookie(setup_tab: Page, worker: FakeWorker) -> None:
    assert await setup_tab.locator("#extension-installed").is_visible()
    assert "Connected" in await pair(setup_tab)
    assert [c["name"] for c in worker.pushed[0]["cookies"]] == ["JSESSIONID"]
    assert "edu-id-secret" not in json.dumps(worker.pushed)
    stored = await setup_tab.context.service_workers[0].evaluate(
        "async () => (await chrome.storage.local.get('pairing')).pairing"
    )
    assert stored == {"instance": WORKER, "code": OWNER}


@pytest.mark.browser
async def test_olat_sign_in_reconnects_by_itself(setup_tab: Page, worker: FakeWorker) -> None:
    await setup_tab.context.clear_cookies()
    assert "Sign in to lms.uzh.ch" in await pair(setup_tab)
    assert worker.pushed == []
    await setup_tab.context.add_cookies([OLAT])
    await setup_tab.context.route("https://lms.uzh.ch/**", lambda r: r.fulfill(body="<p>OLAT</p>"))
    olat = await setup_tab.context.new_page()
    await olat.goto("https://lms.uzh.ch/auth/MyCoursesSite/0")
    for _ in range(20):
        if worker.pushed:
            break
        await olat.wait_for_timeout(100)
    assert worker.pushed[0]["cookies"][0]["value"] == "olat"
