"""``POST /budget``: a hard spending cap, not just an alert.

The project's billing budget publishes to Pub/Sub, whose push subscription calls this route.
Once the cost reaches the budget, billing is unlinked from the project, which stops every
paid service in it (Google's documented pattern for capping costs).
"""

from __future__ import annotations

import base64
import json
import logging
from typing import TYPE_CHECKING

import httpx
from starlette.responses import Response

from olat_mcp.server.hosted.google_caller import GoogleCaller

if TYPE_CHECKING:
    import jwt
    from starlette.requests import Request

    from olat_mcp.server.hosted.settings import HostedSettings

BILLING = "https://cloudbilling.googleapis.com/v1/projects/{project}/billingInfo"
CREDENTIALS_URL = (
    "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token"
)
logger = logging.getLogger(__name__)


def parse_notification(body: bytes) -> tuple[float, float, str]:
    """Cost, budget and currency from a Pub/Sub push envelope; ``ValueError`` if malformed."""
    try:
        data = json.loads(body)["message"]["data"]
        notice = json.loads(base64.b64decode(data, validate=True))
        return float(notice["costAmount"]), float(notice["budgetAmount"]), notice["currencyCode"]
    except (KeyError, TypeError, ValueError) as error:
        msg = "not a Pub/Sub budget notification"
        raise ValueError(msg) from error


class BudgetCap:
    """Answers 204 once handled, 400 for garbage, and 500 so Pub/Sub retries a failed unlink."""

    def __init__(
        self,
        settings: HostedSettings,
        jwks: jwt.PyJWKClient | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        """Accept only the budget's push tokens; ``transport`` replaces the network in tests."""
        self.caller = GoogleCaller(settings.base_url, settings.budget_service_account, jwks)
        self._billing = BILLING.format(project=settings.google_cloud_project)
        self._transport = transport

    async def handle(self, request: Request) -> Response:
        """Check the caller, then unlink billing if the cost has reached the budget."""
        if refusal := await self.caller.refusal(request):
            return refusal
        try:
            cost, budget, currency = parse_notification(await request.body())
        except ValueError:
            return Response(status_code=400)
        if cost < budget:
            return Response(status_code=204)
        logger.warning("cost %s %s reached budget %s: unlinking billing", cost, currency, budget)
        try:
            await self.unlink_billing()
        except (httpx.HTTPError, KeyError, TypeError, ValueError):
            logger.exception("unlinking billing failed; Pub/Sub will retry")
            return Response(status_code=500)
        return Response(status_code=204)

    async def unlink_billing(self) -> None:
        """Detach the project from its billing account with the service's own credentials."""
        async with httpx.AsyncClient(transport=self._transport) as client:
            token = await client.get(CREDENTIALS_URL, headers={"Metadata-Flavor": "Google"})
            token.raise_for_status()
            bearer = {"Authorization": f"Bearer {token.json()['access_token']}"}
            unlinked = await client.put(
                self._billing, json={"billingAccountName": ""}, headers=bearer
            )
            unlinked.raise_for_status()
