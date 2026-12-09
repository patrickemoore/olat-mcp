"""A fake lms.uzh.ch for end-to-end tests: one fake student account behind respx.

>>> with respx.mock(base_url=BASE, assert_all_called=False) as router:
...     site = FakeOlat(router)
"""

from fake_olat.data import (
    BASE,
    COURSE,
    DOCUMENT,
    FINISHED_COURSE,
    FOLDER,
    FORUM,
    ICAL_URL,
    INTRO,
    OTHER_COURSE,
    PAGE,
    PROJECT,
    ROOT,
    RSS_URL,
    SESSION_COOKIE,
    SHEET,
    TASK,
    VOCAB,
)
from fake_olat.site import FakeOlat

__all__ = [
    "BASE",
    "COURSE",
    "DOCUMENT",
    "FINISHED_COURSE",
    "FOLDER",
    "FORUM",
    "ICAL_URL",
    "INTRO",
    "OTHER_COURSE",
    "PAGE",
    "PROJECT",
    "ROOT",
    "RSS_URL",
    "SESSION_COOKIE",
    "SHEET",
    "TASK",
    "VOCAB",
    "FakeOlat",
]
