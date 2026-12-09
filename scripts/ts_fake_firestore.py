"""A stand-in for the Firestore emulator, for ``ts_container_smoke.py``.

Serves the three document calls the TypeScript store makes (GET, PATCH, DELETE) from memory,
so the container keeps its state in "Firestore" without Java or Google credentials. Checks
that every call carries the emulator's ``Bearer owner`` token.
"""

import json
import threading
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PREFIX = "/v1/projects/my-project/databases/(default)/documents/"


class _Handler(BaseHTTPRequestHandler):
    documents: dict[str, bytes]
    calls: list[str]

    def _reply(self, status: int, body: bytes = b"{}") -> None:
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _allowed(self) -> bool:
        self.calls.append(f"{self.command} {self.path}")
        ok = self.path.startswith(PREFIX) and self.headers["Authorization"] == "Bearer owner"
        if not ok:
            self._reply(HTTPStatus.FORBIDDEN)
        return ok

    def do_GET(self) -> None:
        """Read a document, or 404."""
        if self._allowed():
            document = self.documents.get(self.path)
            self._reply(
                HTTPStatus.NOT_FOUND if document is None else HTTPStatus.OK, document or b"{}"
            )

    def do_PATCH(self) -> None:
        """Write a document and answer with it."""
        if self._allowed():
            body = self.rfile.read(int(self.headers["Content-Length"]))
            self.documents[self.path] = json.dumps(json.loads(body)).encode()
            self._reply(HTTPStatus.OK, self.documents[self.path])

    def do_DELETE(self) -> None:
        """Delete a document."""
        if self._allowed():
            self.documents.pop(self.path, None)
            self._reply(HTTPStatus.OK)

    def log_message(self, format: str, *args: object) -> None:  # noqa: A002
        """Stay quiet; the smoke test prints what it checks."""


def start(port: int) -> tuple[ThreadingHTTPServer, list[str]]:
    """Serve on all interfaces (the container reaches it through the Docker host gateway)."""
    calls: list[str] = []
    handler = type("Handler", (_Handler,), {"documents": {}, "calls": calls})
    server = ThreadingHTTPServer(("0.0.0.0", port), handler)  # noqa: S104
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, calls
