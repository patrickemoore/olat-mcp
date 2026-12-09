"""The consent page: plain HTML with inline CSS, so it needs no assets and no script."""

from __future__ import annotations

from html import escape
from urllib.parse import urlsplit

from starlette.responses import HTMLResponse

_STYLE = (
    "body{font:16px system-ui,sans-serif;max-width:26rem;margin:4rem auto;padding:0 1rem}"
    "input,button{font:inherit;width:100%;padding:.6rem;margin:.4rem 0;box-sizing:border-box}"
    "button{cursor:pointer}.err{color:#b00020}.host{font-weight:bold}"
)
_FORM = """<p><strong>{client}</strong> wants to use your OLAT through this server.</p>
<p>After you connect, you will be sent to <span class="host">{host}</span>.</p>
{error}<form method="post" action="consent">
<input type="hidden" name="request" value="{request}">
{code}<button type="submit">Connect</button></form>"""
_CODE = """<label for="code">Owner code</label>
<input id="code" type="password" name="owner_code" autocomplete="current-password" required>
"""
_KNOWN = "<p>This browser is remembered as yours, so no owner code is needed.</p>\n"


def consent_page(  # noqa: PLR0913 - the page's fields
    *,
    client: str,
    redirect_uri: str,
    request: str,
    error: str = "",
    status: int = 200,
    owner: bool = False,
) -> HTMLResponse:
    """Ask for the owner code, naming the client and where the browser goes next.

    The MCP spec requires showing the redirect host, so a lookalike client can't
    silently send the code somewhere else.
    """
    parts = urlsplit(redirect_uri)
    err = f'<p class="err" role="alert">{escape(error)}</p>\n' if error else ""
    body = _FORM.format(
        client=escape(client),
        host=escape(parts.hostname or redirect_uri),
        error=err,
        request=escape(request),
        code=_KNOWN if owner else _CODE,
    )
    return _html(body, status, _origin(parts.scheme, parts.netloc))


def error_page(message: str, status: int = 400) -> HTMLResponse:
    """A page with only a message, for requests that can't be continued."""
    return _html(f'<p class="err">{escape(message)}</p>', status, "")


def _origin(scheme: str, netloc: str) -> str:
    # The 302 after a form post is subject to form-action, so the redirect target is allowed.
    if scheme in {"http", "https"}:
        return f"{scheme}://{netloc}" if _csp_safe(netloc) else ""
    return f"{scheme}:" if _csp_safe(scheme) else ""


def _csp_safe(text: str) -> bool:
    return bool(text) and all(c.isalnum() or c in ".-:[]+" for c in text)


def _html(body: str, status: int, form_target: str) -> HTMLResponse:
    page = (
        '<!doctype html><html lang="en"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        f"<title>Connect to your olat-mcp</title><style>{_STYLE}</style></head>"
        f"<body><h1>Connect to your olat-mcp</h1>\n{body}</body></html>"
    )
    csp = (
        "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; "
        f"form-action 'self' {form_target}"
    )
    headers = {
        "Content-Security-Policy": csp.rstrip(),
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "no-referrer",
        "Cache-Control": "no-store",
    }
    return HTMLResponse(page, status_code=status, headers=headers)
