"""The fake site: routes every request to lms.uzh.ch and records what was asked for."""

from __future__ import annotations

from typing import TYPE_CHECKING
from urllib.parse import parse_qsl, unquote

import httpx
from helpers import fixture

from fake_olat.answers import EVENTS, resource
from fake_olat.data import FRESH_COOKIE, SESSION_COOKIE
from fake_olat.pages import page

if TYPE_CHECKING:
    import respx

_FORM_FIELDS = {"_csrf", "dispatchuri", "dispatchevent"}
# lms.uzh.ch answers events posted without its page scripts with the commands in a tiny page.
_WRAP = "<html><script>function invoke(){{var r = {};if (parent!=self){{}}}}</script></html>"
_REFRESH = {"Set-Cookie": f"JSESSIONID={FRESH_COOKIE}; Path=/; Secure; HttpOnly"}


class FakeOlat:
    """One fake student account on lms.uzh.ch, served through ``router``.

    ``requests`` lists every (method, unquoted path) asked for; ``unexpected`` lists the
    requests the real site would not have answered usefully (unknown paths, component
    GETs, events off the allow-list or with a wrong CSRF token). ``reloads`` counts the
    ``window.name`` reload pages served.
    """

    def __init__(self, router: respx.MockRouter) -> None:
        """Answer every request ``router`` intercepts."""
        self.requests: list[tuple[str, str]] = []
        self.unexpected: list[str] = []
        self.reloads = 0
        self._expired = False
        self._windows: set[str] = set()
        router.route().mock(side_effect=self._handle)

    def expire(self) -> None:
        """End the session: from now on every page is the signed-out start page."""
        self._expired = True

    def _handle(self, request: httpx.Request) -> httpx.Response:
        raw = request.url.raw_path.decode().partition("?")[0]
        path = unquote(raw)
        self.requests.append((request.method, path))
        response = resource(path) if request.method == "GET" else None
        if response is None and not self._signed_in(request):
            response = httpx.Response(200, text=fixture("signed_out.html"))
        elif response is None and request.method == "POST":
            response = self._event(path, dict(parse_qsl(request.content.decode())))
        elif response is None:
            response = self._page(raw, path, request.url.params.get("oow", ""))
        if response is None:
            self.unexpected.append(f"{request.method} {path}")
            return httpx.Response(404, text="<html><body>Not found</body></html>")
        return response

    def _signed_in(self, request: httpx.Request) -> bool:
        cookies = dict(
            p.strip().partition("=")[::2] for p in request.headers.get("cookie", "").split(";")
        )
        return not self._expired and cookies.get("JSESSIONID") in {SESSION_COOKIE, FRESH_COOKIE}

    def _page(self, raw: str, path: str, window: str) -> httpx.Response | None:
        html = page(path)
        if html is None:
            return None
        if window not in self._windows:  # a window OLAT does not know yet: reload page
            if window:
                self._windows.add(window)
            self.reloads += 1
            reload = fixture("reload.html").replace("/auth/MyCoursesSite/0", raw)
            return httpx.Response(200, text=reload)
        return httpx.Response(200, text=html, headers=_REFRESH)

    def _event(self, target: str, form: dict[str, str]) -> httpx.Response | None:
        params = {k: v for k, v in form.items() if k not in _FORM_FIELDS}
        if len(params) != 1:
            return None
        ((name, value),) = params.items()
        csrf, answer = EVENTS.get((target, name), ("", None))
        if answer is None or not csrf or form.get("_csrf") != csrf:
            return None
        response = answer(value)
        return response and httpx.Response(200, text=_WRAP.format(response.text))
