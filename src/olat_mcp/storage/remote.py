"""The student's own olat-mcp instance, reached over HTTPS with their owner code.

``olat-mcp login --to URL`` uses this to hand a fresh session to the Cloud Run service, so
the laptop needs neither gcloud nor Google credentials. The service only accepts sessions;
it never hands one back.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

import httpx

if TYPE_CHECKING:
    from olat_mcp.client.session import SessionState

LOCAL_HOSTS = frozenset({"localhost", "127.0.0.1"})


class WrongOwnerCodeError(RuntimeError):
    """The instance answered 401: the owner code is wrong."""


def service_url(raw: str) -> str:
    """Normalise an instance URL: no trailing slash or ``/mcp``; https unless local."""
    url = httpx.URL(raw.strip()).copy_with(query=None, fragment=None)
    local = url.scheme == "http" and url.host in LOCAL_HOSTS
    if not url.host or (url.scheme != "https" and not local):
        msg = f"--to needs your instance's https:// URL, not {raw!r}"
        raise ValueError(msg)
    return str(url).rstrip("/").removesuffix("/mcp").rstrip("/")


class RemoteSessionStore:
    """Saves or deletes the session on the instance at ``url``; it cannot load it."""

    def __init__(self, url: str, owner_code: str, client: httpx.Client | None = None) -> None:
        """Talk to ``url`` (see :func:`service_url`) with ``owner_code``."""
        self.url = url
        self.owner_code = owner_code
        self._client = client or httpx.Client(timeout=30)

    def load(self) -> SessionState | None:
        """Not possible: the instance never hands out its session."""
        msg = "the instance never hands out its OLAT session"
        raise NotImplementedError(msg)

    def save(self, state: SessionState) -> None:
        """Send ``state`` to the instance, replacing its session."""
        self._send("POST", state.to_json())

    def clear(self) -> None:
        """Make the instance delete its session."""
        self._send("DELETE")

    def pair(self) -> str:
        """A short-lived link that marks this browser as the owner's, then opens Claude."""
        return str(self._send("POST", path="/pair").json()["url"])

    def _send(self, method: str, body: str | None = None, path: str = "/session") -> httpx.Response:
        headers = {"Authorization": f"Bearer {self.owner_code}"}
        if body is not None:
            headers["Content-Type"] = "application/json"
        try:
            response = self._client.request(
                method, f"{self.url}{path}", content=body, headers=headers
            )
        except httpx.TransportError as exc:
            msg = f"could not reach {self.url}: {exc}"
            raise RuntimeError(msg) from exc
        _check(response)
        return response


def _check(response: httpx.Response) -> None:
    status = response.status_code
    if status == httpx.codes.UNAUTHORIZED:
        msg = "the instance rejected the owner code."
        raise WrongOwnerCodeError(msg)
    if status == httpx.codes.TOO_MANY_REQUESTS:
        msg = "too many wrong owner codes; the instance is locked. Try again in 15 minutes."
        raise RuntimeError(msg)
    if not response.is_success:
        request = response.request
        msg = f"the instance answered HTTP {status} to {request.method} {request.url.path}"
        raise RuntimeError(msg)
