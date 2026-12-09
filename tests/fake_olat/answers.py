"""What the fake site answers to the allow-listed UI events and to resource GETs."""

from __future__ import annotations

from typing import TYPE_CHECKING

import httpx
from helpers import commands, fixture

from fake_olat.data import (
    BASE,
    DOCUMENT_EVENT,
    DOWNLOADS,
    FILE_NAMES,
    FILES,
    ICAL_URL,
    PAGE_SRC,
    RSS_URL,
    THREAD_URL,
)
from fake_olat.pages import e2e_fixture

if TYPE_CHECKING:
    from collections.abc import Callable

    type Answer = Callable[[str], httpx.Response | None]


def _tab(value: str) -> httpx.Response | None:
    pages = {"My": fixture("courses.html"), "Closed": e2e_fixture("finished.html")}
    return commands(pages[value]) if value in pages else None


def _select(row: str) -> httpx.Response | None:
    threads = {"0": fixture("thread.html"), "1": e2e_fixture("study_group.html")}
    if row not in threads:
        return None
    return commands(threads[row], businessPath=f"{THREAD_URL}{501 + int(row)}")


def _taid(tab: str) -> httpx.Response | None:
    tabs = {"1": "<p>No subscriptions.</p>", "2": f"<p>Your feed:</p><pre>{RSS_URL}</pre>"}
    return commands(tabs[tab]) if tab in tabs else None


def _download(rows: dict[str, str]) -> Answer:
    def answer(row: str) -> httpx.Response | None:
        target = rows.get(row)
        return commands(redirect=target) if target else None

    return answer


# (target URL, event parameter) -> (expected CSRF token, answer to the parameter's value)
EVENTS: dict[tuple[str, str], tuple[str, Answer]] = {
    ("/auth/1:2:3:ofo_100:fid/", "tab"): ("csrf-courses", _tab),
    ("/auth/1:2:5:ofo_300:fid/", "select"): ("csrf-forum", _select),
    ("/auth/7:1:2:2:1/", "taid"): ("csrf-noti", _taid),
    (DOCUMENT_EVENT, "cid"): ("csrf-doc", _download({"run.download": "/m/dl-vocab/"})),
} | {(action, "download"): (csrf, _download(rows)) for action, (csrf, rows) in DOWNLOADS.items()}


def resource(path: str) -> httpx.Response | None:
    """A mapper resource or token feed; these work without a session."""
    if path in FILES:
        headers = {"content-type": "application/octet-stream"}
        if path in FILE_NAMES:
            headers["content-disposition"] = f"attachment; filename*=UTF-8''{FILE_NAMES[path]}"
        return httpx.Response(200, content=FILES[path], headers=headers)
    texts = {
        PAGE_SRC: ("page.html", "text/html; charset=utf-8"),
        RSS_URL.removeprefix(BASE): ("feed.rss", "application/rss+xml"),
        ICAL_URL.removeprefix(BASE): ("feed.ics", "text/calendar"),
    }
    if path not in texts:
        return None
    name, kind = texts[path]
    return httpx.Response(200, text=fixture(name), headers={"content-type": kind})
