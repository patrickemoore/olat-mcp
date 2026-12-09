"""Check the TypeScript image over HTTP: ``python3 scripts/ts_container_smoke.py IMAGE``.

The container runs with Cloud Run's settings, but ``FIRESTORE_EMULATOR_HOST`` points its store at
a stand-in on this machine, so no Google access is needed. Checks the guards, pushes a session
with the owner code, then takes the owner-code OAuth flow through to an initialize.
"""

import contextlib
import json
import subprocess
import sys
import time
from http import HTTPStatus

from ts_fake_firestore import start
from ts_smoke_http import BASE, MCP, OWNER, PORT, expect, send, token

FIRESTORE_PORT = 18682

ENV = {
    "OLAT_MCP_BASE_URL": BASE,
    "OLAT_MCP_OWNER_CODE": OWNER,
    "OLAT_MCP_SESSION_KEY": "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
    "OLAT_MCP_KEEPALIVE_SERVICE_ACCOUNT": "keepalive@project.iam.gserviceaccount.com",
    "OLAT_MCP_BUDGET_SERVICE_ACCOUNT": "budget@project.iam.gserviceaccount.com",
    "GOOGLE_CLOUD_PROJECT": "my-project",
    "FIRESTORE_EMULATOR_HOST": f"host.docker.internal:{FIRESTORE_PORT}",
}
PARAMS = {
    "protocolVersion": "2025-06-18",
    "capabilities": {},
    "clientInfo": {"name": "smoke", "version": "1"},
}
INIT = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": PARAMS}).encode()


def _docker(*args: str) -> str:
    done = subprocess.run(["docker", *args], check=True, capture_output=True, text=True)  # noqa: S603, S607
    return done.stdout.strip()


def _wait() -> None:
    for _ in range(30):
        with contextlib.suppress(OSError):
            send("/")
            return
        time.sleep(1)


def _check() -> None:
    status, headers, _ = send("/mcp", INIT, MCP)
    challenge = headers.get("WWW-Authenticate", "")
    expect(f"POST /mcp {status} {challenge}", ok="resource_metadata=" in challenge)
    for path in ("/keepalive", "/budget", "/session"):
        status = send(path, b"{}")[0]
        expect(f"POST {path} without credentials {status}", ok=status == HTTPStatus.UNAUTHORIZED)
    status = send("/session", b"{}", {"Authorization": f"Bearer {OWNER}"})[0]
    expect(f"POST /session with the owner code only {status}", ok=status == HTTPStatus.BAD_REQUEST)
    status, _, body = send("/mcp", INIT, {**MCP, "Authorization": f"Bearer {token()}"})
    server = json.loads(body)["result"]["serverInfo"] if status == HTTPStatus.OK else None
    expect(f"POST /mcp initialize with a token {status}: {server}", ok=server is not None)


def main(image: str) -> int:
    """Start ``image`` as Cloud Run does, run the checks, print its logs on failure, remove it."""
    flags = [flag for key, value in ENV.items() for flag in ("--env", f"{key}={value}")]
    flags += ["-p", f"127.0.0.1:{PORT}:8080", "--add-host=host.docker.internal:host-gateway"]
    firestore, calls = start(FIRESTORE_PORT)
    container = _docker("run", "-d", *flags, image, "serve", "--http")
    try:
        _wait()
        _check()
        expect(f"state kept in Firestore ({len(calls)} calls)", ok=any("PATCH" in c for c in calls))
    except (RuntimeError, OSError, ValueError, KeyError) as error:
        sys.stderr.write(f"FAIL {error}\n--- container logs ---\n{_docker('logs', container)}\n")
        return 1
    finally:
        _docker("rm", "--force", container)
        firestore.shutdown()
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:]))
