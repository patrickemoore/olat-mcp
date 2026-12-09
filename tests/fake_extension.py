"""The student's instance and the extension's id, for the browser extension's tests."""

from __future__ import annotations

import json
from typing import TYPE_CHECKING, Any

from fake_cloud import SETUP_PAGE, SITE

if TYPE_CHECKING:
    from playwright.async_api import BrowserContext, Route


class Instance:
    """The student's instance: records each pushed session."""

    def __init__(self) -> None:
        """Start with nothing pushed."""
        self.pushed: list[dict[str, Any]] = []

    async def session(self, route: Route) -> None:
        """Accept the session, as /session does once OLAT confirms it."""
        self.pushed.append(json.loads(route.request.post_data or "{}"))
        await route.fulfill(status=204, headers={"Access-Control-Allow-Origin": "*"})


async def with_extension_id(context: BrowserContext) -> str:
    """Serve the page's config with the unpacked extension's id; return the id."""
    worker = context.service_workers or [await context.wait_for_event("serviceworker")]
    extension_id = worker[0].url.split("/")[2]
    text = (SITE / "js" / "config.js").read_text(encoding="utf-8")
    text = text.replace("EXTENSION_IDS = [];", f'EXTENSION_IDS = ["{extension_id}"];')

    async def config(route: Route) -> None:
        await route.fulfill(body=text, content_type="text/javascript")

    await context.route(f"{SETUP_PAGE}js/config.js", config)
    return extension_id
