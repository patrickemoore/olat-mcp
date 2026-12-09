"""The setup page from the Worker address to the Claude link, in a real browser."""

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest

from web.fake_worker import OWNER, SETUP_PAGE, TICKET, WORKER, FakeWorker

if TYPE_CHECKING:
    from playwright.async_api import Page

DEPLOY = "https://deploy.workers.cloudflare.com/?url=https://github.com/patrickemoore/olat-mcp/tree/main/ts"


async def connect(page: Page, address: str = "olat-mcp.student.workers.dev/mcp") -> list[str]:
    """Open the page, paste the Worker's address and submit; return the page's errors."""
    errors: list[str] = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    await page.goto(SETUP_PAGE)
    await page.fill("#worker-url", address)
    await page.click("#connect")
    return errors


@pytest.mark.browser
async def test_fresh_worker_is_claimed(
    page: Page, worker: FakeWorker, elsewhere: list[str]
) -> None:
    assert await page.goto(SETUP_PAGE)
    assert await page.get_attribute("#deploy", "href") == DEPLOY
    errors = await connect(page)
    await page.wait_for_selector("#done:not([hidden])")
    assert await page.text_content("#owner-code") == OWNER
    assert await page.text_content("#mcp-url") == f"{WORKER}/mcp"
    assert "not installed" in (await page.text_content("#extension-status") or "")
    assert worker.calls == [("POST", "/claim")]
    assert elsewhere == []
    assert errors == []


@pytest.mark.browser
async def test_a_bad_address_is_refused_before_any_request(page: Page, worker: FakeWorker) -> None:
    await connect(page, "http://olat-mcp.student.workers.dev")
    await page.wait_for_selector("#error:not([hidden])")
    assert "not a Worker address" in (await page.text_content("#error") or "")
    assert worker.calls == []
    assert await page.is_hidden("#done")


@pytest.mark.browser
async def test_a_claimed_worker_asks_for_the_saved_code(page: Page, worker: FakeWorker) -> None:
    worker.claimed = True
    await connect(page)
    await page.wait_for_selector("#code-form:not([hidden])")
    await page.fill("#code-input", "a-wrong-guess")
    await page.click("#code-form button")
    await page.wait_for_selector("#error:not([hidden])")
    assert "did not accept" in (await page.text_content("#error") or "")
    await page.fill("#code-input", f" {OWNER} ")
    await page.click("#code-form button")
    await page.wait_for_selector("#done:not([hidden])")
    assert await page.is_hidden("#error")
    assert await page.text_content("#owner-code") == OWNER


@pytest.mark.browser
async def test_add_to_claude_pairs_this_browser(page: Page) -> None:
    await connect(page)
    await page.wait_for_selector("#done:not([hidden])")
    async with page.context.expect_page() as popup:
        await page.click("#claude")
    tab = await popup.value
    await tab.wait_for_url(TICKET)


@pytest.mark.browser
async def test_reload_keeps_the_code_without_claiming_again(page: Page, worker: FakeWorker) -> None:
    await connect(page)
    await page.wait_for_selector("#done:not([hidden])")
    await page.reload()
    await page.wait_for_selector("#done:not([hidden])")
    assert await page.text_content("#owner-code") == OWNER
    await page.click("#connect")
    await page.wait_for_selector("#done:not([hidden])")
    assert worker.calls == [("POST", "/claim")]
