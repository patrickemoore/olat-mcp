"""Check the HTTP endpoints of a container image: ``python3 scripts/container_smoke.py IMAGE``.

Dummy settings; ``FIRESTORE_EMULATOR_HOST`` at a closed port starts Google's client credential-free.
"""

import contextlib
import json
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from http import HTTPStatus

TIMEOUT = 60.0
PORT = 18080  # on the host; the server listens on its default 8080 in the container
BASE = f"http://127.0.0.1:{PORT}/"
ENV = [
    f"OLAT_MCP_BASE_URL={BASE}",
    "OLAT_MCP_GITHUB_CLIENT_ID=Ov23liexample",
    "OLAT_MCP_GITHUB_CLIENT_SECRET=github-secret",
    "OLAT_MCP_ALLOWED_GITHUB_LOGIN=Student",
    "OLAT_MCP_SESSION_KEY=a-long-random-deployment-secret",
    "OLAT_MCP_KEEPALIVE_SERVICE_ACCOUNT=keepalive@project.iam.gserviceaccount.com",
    "GOOGLE_CLOUD_PROJECT=my-project",
    "FIRESTORE_EMULATOR_HOST=127.0.0.1:9",
]
PARAMS = {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "smoke"}}
INITIALIZE = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": PARAMS})
HEADERS = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))  # never via a proxy


def _docker(*args: str, capture: bool = True) -> str:
    out = subprocess.PIPE if capture else None
    result = subprocess.run(["docker", *args], check=True, stdout=out, text=True)  # noqa: S603, S607
    return (result.stdout or "").strip()


def _start(image: str) -> str:
    flags = [flag for kv in ENV for flag in ("--env", kv)]
    return _docker("run", "-d", "-p", f"127.0.0.1:{PORT}:8080", *flags, image, "serve", "--http")


def _request(url: str, body: bytes | None = None) -> tuple[int, str, bytes]:
    request = urllib.request.Request(url, body, HEADERS)  # noqa: S310 - http://127.0.0.1 only
    try:
        with _OPENER.open(request, timeout=5) as response:
            return response.status, response.headers.get("WWW-Authenticate", ""), response.read()
    except urllib.error.HTTPError as error:
        return error.code, error.headers.get("WWW-Authenticate", ""), error.read()


def _expect(message: str, *, ok: bool) -> None:
    if not ok:
        raise RuntimeError(message)
    sys.stdout.write(f"ok   {message}\n")


def _wait(container: str) -> None:
    deadline = time.monotonic() + TIMEOUT
    running = ("inspect", "--format", "{{.State.Running}}", container)
    while time.monotonic() < deadline and _docker(*running) == "true":
        with contextlib.suppress(OSError):
            _request(BASE + "keepalive", b"")
            return
        time.sleep(1)
    _expect(f"container keeps running and answers within {TIMEOUT:.0f}s", ok=False)


def _check() -> None:
    status, challenge, _ = _request(BASE + "mcp", INITIALIZE.encode())
    url = next(iter(re.findall(r'resource_metadata="([^"]+)"', challenge)), "")
    _expect(f"POST /mcp {status} {challenge}", ok=status == HTTPStatus.UNAUTHORIZED and url != "")
    status, _, body = _request(url)
    servers = json.loads(body).get("authorization_servers") if status == HTTPStatus.OK else None
    _expect(f"GET {url} {status}, authorization servers {servers}", ok=servers == [BASE])
    status, _, _ = _request(BASE + "keepalive", b"")
    _expect(f"POST /keepalive {status}", ok=status == HTTPStatus.UNAUTHORIZED)


def main(image: str) -> int:
    """Start ``image``, run the checks, print its logs on failure, and remove it."""
    container = _start(image)
    try:
        _wait(container)
        _check()
    except (RuntimeError, OSError, ValueError) as error:
        sys.stderr.write(f"FAIL {error}\n--- container logs ---\n")
        _docker("logs", container, capture=False)
        return 1
    finally:
        _docker("rm", "--force", container)
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:]))
