from __future__ import annotations

import asyncio
from typing import Any

import pytest
from browser_fakes import FakeBrowser, FakeChromium, FakeContext, FakePage, cookie, install

from olat_mcp.client.auth import browser

BASE = "https://lms.uzh.ch"
COURSES = f"{BASE}/auth/MyCoursesSite/0"


def test_is_olat_page() -> None:
    assert browser.is_olat_page(COURSES)
    assert not browser.is_olat_page(f"{BASE}/dmz/")
    assert not browser.is_olat_page("https://login.eduid.ch/idp/profile/SAML2")


async def test_wait_returns_once_any_tab_is_signed_in() -> None:
    eduid = FakePage("https://login.eduid.ch/")
    navigating = FakePage(f"{BASE}/auth/x", result=RuntimeError("navigating"))
    context = FakeContext([eduid, navigating], [])
    task = asyncio.create_task(browser.wait_until_signed_in(context, poll=0))
    await asyncio.sleep(0.01)
    assert not task.done()
    context.pages.append(FakePage(COURSES))
    await asyncio.wait_for(task, 1)


async def test_wait_ignores_the_signed_out_start_page() -> None:
    context = FakeContext([FakePage(f"{BASE}/auth/x", result=False)], [])
    with pytest.raises(TimeoutError):
        await asyncio.wait_for(browser.wait_until_signed_in(context, poll=0), 0.05)


async def test_wait_fails_when_the_window_is_closed() -> None:
    with pytest.raises(browser.SignInError, match="closed"):
        await browser.wait_until_signed_in(FakeContext([], []))


async def test_launch_falls_back_to_the_next_browser() -> None:
    fake = FakeBrowser(FakeContext([], []))
    chromium: Any = FakeChromium(fake, missing={"msedge"})
    launched: object = await browser.launch(chromium)
    assert launched is fake
    assert chromium.tried == ["msedge", "chrome"]


async def test_launch_explains_when_no_browser_works() -> None:
    chromium: Any = FakeChromium(FakeBrowser(FakeContext([], [])), {"msedge", "chrome", None})
    with pytest.raises(browser.SignInError, match="playwright install chromium") as info:
        await browser.launch(chromium)
    assert "chromium: None is not installed" in str(info.value)
    assert "long details" not in str(info.value)


async def test_capture_keeps_only_olat_cookies(monkeypatch: pytest.MonkeyPatch) -> None:
    page = FakePage(COURSES)
    cookies = [
        cookie("JSESSIONID", "lms.uzh.ch"),
        cookie("_shibsession_x", ".lms.uzh.ch"),
        cookie("idp_session", "login.eduid.ch"),
        cookie("tracking", ".uzh.ch"),
    ]
    fake = install(monkeypatch, page, cookies)
    state = await browser.capture_session(5)
    assert [c.name for c in state.cookies] == ["JSESSIONID", "_shibsession_x"]
    assert {c.domain for c in state.cookies} == {"lms.uzh.ch"}
    assert page.visited == [browser.START_URL]
    assert fake.context.asked_for == BASE
    assert fake.closed


async def test_capture_times_out_and_closes_the_browser(monkeypatch: pytest.MonkeyPatch) -> None:
    fake = install(monkeypatch, FakePage("https://login.eduid.ch/"), [])
    with pytest.raises(browser.SignInError, match="not signed in after 0 seconds"):
        await browser.capture_session(0.01)
    assert fake.closed
