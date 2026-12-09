"""Google, GitHub and a student's instance as the setup page sees them, for Playwright routes."""

from __future__ import annotations

import base64
import json
from pathlib import Path
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from playwright.async_api import Route

SETUP_PAGE = "https://patrickemoore.github.io/olat-mcp/"
SITE = Path(__file__).parents[1] / "web" / "setup"
INSTANCE = "https://olat-mcp-42.europe-west6.run.app"
OWNER = "owner-code-for-the-browser-test"
# Stands in for Google Identity Services: consent is granted at once.
SIGN_IN = (
    "window.google = {accounts: {oauth2: {initTokenClient: (c) => "
    "({requestAccessToken: () => c.callback({access_token: 'ya29.test'})})}}};"
)
CORS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, content-type",
}
DONE: dict[str, Any] = {"name": "operations/x", "done": True, "response": {}}
ACCOUNTS = [
    {"name": "billingAccounts/AAA", "displayName": "Personal"},
    {"name": "billingAccounts/BBB", "displayName": "Lab"},
]
SECRET = base64.b64encode(OWNER.encode()).decode()
LOGS = "https://console.cloud.google.com/cloud-build/builds"
BUILDS = "cloudbuild.googleapis.com/v1/projects/olat-mcp-new/builds"
ANSWERS: list[tuple[str, str, Any]] = [
    ("GET", "api.github.com/repos/", {"tag_name": "v0.2.0"}),
    ("GET", "cloudresourcemanager.googleapis.com/v3/projects:search", {}),
    ("POST", "cloudresourcemanager.googleapis.com/v3/projects", {"name": "operations/cp"}),
    (
        "GET",
        "cloudresourcemanager.googleapis.com/v3/operations/cp",
        {**DONE, "response": {"projectId": "olat-mcp-new", "name": "projects/42"}},
    ),
    ("GET", "cloudbilling.googleapis.com/v1/projects/", {}),
    ("GET", "cloudbilling.googleapis.com/v1/billingAccounts", {"billingAccounts": ACCOUNTS}),
    ("PUT", "cloudbilling.googleapis.com/v1/projects/", {}),
    ("POST", "serviceusage.googleapis.com/", DONE),
    ("GET", "storage.googleapis.com/", {}),
    ("POST", "iam.googleapis.com/", {}),
    ("POST", "cloudresourcemanager.googleapis.com/v1/projects/", {}),
    (
        "POST",
        BUILDS,
        {"metadata": {"build": {"id": "b", "status": "QUEUED", "logUrl": LOGS}}},
    ),
    ("GET", f"{BUILDS}/b", {"id": "b", "status": "SUCCESS"}),
    (
        "GET",
        "secretmanager.googleapis.com/",
        {"payload": {"data": base64.b64encode(OWNER.encode()).decode()}},
    ),
    ("POST", f"{INSTANCE.removeprefix('https://')}/pair", {"url": f"{INSTANCE}/remember?ticket=t"}),
]


class FakeCloud:
    """Answers the page's requests and remembers them."""

    def __init__(self) -> None:
        """Start with no requests seen."""
        self.calls: list[tuple[str, str, Any]] = []

    async def api(self, route: Route) -> None:
        """Answer an API call from :data:`ANSWERS`, preferring the longest matching prefix."""
        request = route.request
        if request.method == "OPTIONS":
            await route.fulfill(status=204, headers=CORS)
            return
        url = request.url.removeprefix("https://")
        self.calls.append(
            (request.method, url, request.post_data_json if request.post_data else None)
        )
        matches = [a for a in ANSWERS if a[0] == request.method and url.startswith(a[1])]
        if not matches:
            await route.fulfill(status=404, json={"error": {"message": f"no fake for {url}"}})
            return
        body = max(matches, key=lambda a: len(a[1]))[2]
        await route.fulfill(status=200, body=json.dumps(body), headers=CORS)

    @staticmethod
    async def site(route: Route) -> None:
        """Serve the setup page's files as GitHub Pages would."""
        path = route.request.url.removeprefix(SETUP_PAGE).split("?")[0] or "index.html"
        await route.fulfill(path=SITE / path)

    @staticmethod
    async def sign_in(route: Route) -> None:
        """Serve the stand-in for Google's sign-in library."""
        await route.fulfill(body=SIGN_IN, content_type="text/javascript")
