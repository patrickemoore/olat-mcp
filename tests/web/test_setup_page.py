"""The setup page from sign-in to the Claude link, in a real browser against faked APIs."""

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest
from fake_cloud import INSTANCE, OWNER, SETUP_PAGE

if TYPE_CHECKING:
    from fake_cloud import FakeCloud
    from playwright.async_api import Page

STEPS = ["release", "project", "billing", "apis", "bucket", "builder", "deploy", "finish"]


async def run_setup(page: Page) -> None:
    """Open the page, sign in and pick the second billing account."""
    errors: list[str] = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    await page.goto(SETUP_PAGE)
    await page.click("#start")
    await page.wait_for_selector("#billing-choose:not([hidden])")
    await page.select_option("#billing-select", "billingAccounts/BBB")
    await page.click("#billing-continue")
    await page.wait_for_selector("#done:not([hidden])", timeout=15_000)
    assert errors == []


@pytest.mark.browser
async def test_first_time_setup(page: Page, cloud: FakeCloud) -> None:
    await run_setup(page)
    for step in STEPS:
        assert await page.get_attribute(f'[data-step="{step}"]', "data-state") == "done"
    assert await page.text_content("#mcp-url") == f"{INSTANCE}/mcp"
    assert await page.text_content("#owner-code") == OWNER
    assert "Not installed" in (await page.text_content("#extension-status") or "")
    linked = [body for method, url, body in cloud.calls if method == "PUT" and "billing" in url]
    assert linked == [{"billingAccountName": "billingAccounts/BBB"}]


@pytest.mark.browser
async def test_add_to_claude_pairs_this_browser(page: Page) -> None:
    await run_setup(page)
    async with page.context.expect_page() as popup:
        await page.click("#claude")
    tab = await popup.value
    await tab.wait_for_url(f"{INSTANCE}/remember?ticket=t")


@pytest.mark.browser
async def test_reload_keeps_the_result(page: Page) -> None:
    await run_setup(page)
    await page.reload()
    await page.wait_for_selector("#done:not([hidden])")
    assert await page.text_content("#owner-code") == OWNER
