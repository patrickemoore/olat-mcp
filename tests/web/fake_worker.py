"""The setup page's site and a student's Cloudflare Worker, faked for Playwright routes."""

from __future__ import annotations

import json
from pathlib import Path
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from playwright.async_api import BrowserContext, Route

SETUP_PAGE = "https://patrickemoore.github.io/olat-mcp/"
SITE = Path(__file__).parents[2] / "web" / "setup"
WORKER = "https://olat-mcp.student.workers.dev"
OWNER = "owner-code-for-the-browser-test"
TICKET = f"{WORKER}/remember?ticket=t"
CORS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "POST, DELETE",
}


class FakeWorker:
    """The student's Worker: /claim, /pair, /session and /remember, as ts/src/auth serves them."""

    def __init__(self, *, claimed: bool = False) -> None:
        """Start fresh, or as a Worker someone already claimed."""
        self.claimed = claimed
        self.calls: list[tuple[str, str]] = []
        self.pushed: list[dict[str, Any]] = []

    async def route(self, route: Route) -> None:
        """Answer one request to the Worker and remember it."""
        request = route.request
        if request.method == "OPTIONS":
            await route.fulfill(status=204, headers=CORS)
            return
        path = request.url.removeprefix(WORKER).split("?")[0]
        self.calls.append((request.method, path))
        status, body = self.answer(request.method, path, request.headers, request.post_data)
        content = "text/html" if path == "/remember" else "application/json"
        await route.fulfill(status=status, body=body, headers=CORS, content_type=content)

    def answer(
        self, method: str, path: str, headers: dict[str, str], data: str | None
    ) -> tuple[int, str]:
        """The status and body the Worker answers with."""
        if (method, path) == ("POST", "/claim"):
            return self.claim()
        if (method, path) == ("GET", "/remember"):
            return 200, "<p>Claude</p>"
        if method != "POST" or path not in {"/pair", "/session"}:
            return 404, "Not found"
        if headers.get("authorization") != f"Bearer {OWNER}":
            return 401, ""
        if path == "/pair":
            return 200, json.dumps({"url": TICKET})
        self.pushed.append(json.loads(data or "{}"))
        return 204, ""

    def claim(self) -> tuple[int, str]:
        """201 with the owner code for the first caller, 409 after."""
        if self.claimed:
            return 409, json.dumps({"error": "This instance already has an owner code."})
        self.claimed = True
        return 201, json.dumps({"owner_code": OWNER, "mcp_url": f"{WORKER}/mcp"})


async def site(route: Route) -> None:
    """Serve the setup page's files as GitHub Pages would."""
    path = route.request.url.removeprefix(SETUP_PAGE).split("?")[0] or "index.html"
    await route.fulfill(path=SITE / path)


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
