"""Live check of a hosted instance: sign in with the owner code, call every tool once.

Prints ok/error and a count per tool, never course content, so it is safe for public CI logs.
Usage: OLAT_MCP_OWNER_CODE=... uv run python scripts/live_mcp.py https://olat-mcp-N....run.app
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import os
import secrets
import sys
from typing import Any
from urllib.parse import parse_qs, urlsplit

import httpx
from fastmcp import Client

REDIRECT = "http://127.0.0.1:8976/callback"


def _arg(url: str, name: str) -> str:
    return parse_qs(urlsplit(url).query)[name][0]


async def token(http: httpx.AsyncClient, owner_code: str) -> str:
    """Register, authorize with the owner code and exchange the code, as an MCP client does."""
    body = {"redirect_uris": [REDIRECT], "token_endpoint_auth_method": "none"}
    client_id = (await http.post("/register", json=body)).json()["client_id"]
    verifier = secrets.token_urlsafe(48)
    digest = hashlib.sha256(verifier.encode()).digest()
    challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode()
    params = {"response_type": "code", "client_id": client_id, "redirect_uri": REDIRECT}
    pkce = {"code_challenge": challenge, "code_challenge_method": "S256", "state": "s"}
    pending = await http.get("/authorize", params={**params, **pkce})
    form = {"request": _arg(pending.headers["location"], "request"), "owner_code": owner_code}
    code = _arg((await http.post("/consent", data=form)).headers["location"], "code")
    grant = {"grant_type": "authorization_code", "code": code, "code_verifier": verifier}
    answer = await http.post("/token", data={**grant, "redirect_uri": REDIRECT, **params})
    return str(answer.json()["access_token"])


def _size(data: Any) -> int:  # noqa: ANN401 - any tool result
    if isinstance(data, dict):
        inner = [v for v in data.values() if isinstance(v, list)]
        return len(inner[0]) if inner else len(data)
    return len(data) if isinstance(data, (list, str)) else 1


async def call(mcp: Client[Any], name: str, **args: object) -> Any:  # noqa: ANN401
    """Call one tool and print its outcome; return its structured result or ``None``."""
    result = await mcp.call_tool(name, args, raise_on_error=False)
    data = (result.structured_content or {}).get("result", result.structured_content)
    reason = str(getattr(result.content[0], "text", ""))[:40] if result.content else ""
    status = f"error: {reason}" if result.is_error else f"ok ({_size(data)})"
    print(f"{name}: {status}")  # noqa: T201 - this script reports to the console
    return None if result.is_error else data


def _first(nodes: list[dict[str, Any]], kind: str) -> str | None:
    return next((n["id"] for n in nodes if n["type"] == kind), None)  # first node of a type


async def course(mcp: Client[Any], key: str) -> None:
    """The tools that work on one course's menu nodes."""
    nodes = await call(mcp, "course_tree", course=key) or []
    if page := _first(nodes, "page"):
        await call(mcp, "read_node", course=key, node=page)
    if folder := _first(nodes, "folder"):
        listing = await call(mcp, "list_folder", course=key, node=folder) or {}
        files = [e["name"] for e in listing.get("entries", []) if not e["is_folder"]]
        if files:
            await call(mcp, "read_file", course=key, node=folder, path=files[0])
    if forum := _first(nodes, "forum"):
        threads = await call(mcp, "forum_threads", course=key, node=forum) or []
        if threads:
            await call(mcp, "read_thread", course=key, node=forum, index=threads[0]["index"])


async def main(url: str) -> None:
    """Every tool once, starting from the course list."""
    async with httpx.AsyncClient(base_url=url, timeout=60) as http:
        bearer = await token(http, os.environ["OLAT_MCP_OWNER_CODE"])
    async with Client(f"{url}/mcp", auth=bearer, timeout=300) as mcp:
        print("tools:", len(await mcp.list_tools()))  # noqa: T201
        await call(mcp, "session_status")
        courses = await call(mcp, "list_courses") or []
        for name in ("whats_new", "deadlines", "grades", "changes"):
            await call(mcp, name)
        for info in courses:
            await course(mcp, info["key"])
        hits = await call(mcp, "search", query="exam") or {}
        if found := hits.get("results"):
            await call(mcp, "fetch", id=found[0]["id"])


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1].rstrip("/")))
