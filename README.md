# olat-mcp

An [MCP](https://modelcontextprotocol.io) server for OLAT at the University of Zurich
([lms.uzh.ch](https://lms.uzh.ch), which runs OpenOLAT). It lets an MCP client list your
courses, browse course menus, read pages and folders, and download files, using your own
OLAT session.

Status: early development. Nothing here is usable yet.

This is a personal project by a UZH student. It is not affiliated with or endorsed by the
University of Zurich or frentix.

## Design

These are the decisions the code is built around, and why.

**Web session over plain HTTP, no browser.** OLAT's REST API (`/restapi/`) returns 403 to
students, on and off the UZH network, so it is not an option. The web UI works from
anywhere with a session cookie, and course nodes have stable deep links
(`/auth/RepositoryEntry/<key>/CourseNode/<id>`). The client is `httpx` plus an HTML parser
(`selectolax`). A browser (Playwright) is used only for the one-time edu-ID sign-in, because
that flow needs JavaScript and sometimes MFA.

**Only safe GETs of stable URLs.** The client requests deep links and download URLs and never
replays OLAT's AJAX component URLs, which are tied to UI state and can trigger actions.

**Read-only.** Version 1 has no tools that change anything on OLAT. If write tools (forum
posts, uploads) are ever added they will be opt-in and confirmed per action.

**Local only.** The server runs on your own machine over stdio. Your session cookie is stored
in the operating system's credential store via `keyring` (Windows Credential Manager, macOS
Keychain, Secret Service on Linux), never in a plain file. Your edu-ID password is never seen
or stored.

**WebDAV when available.** On the UZH network or VPN, OLAT's WebDAV endpoint is used for
folder listings and downloads if you have set a WebDAV password. It is detected
automatically; the server never asks you to connect to the VPN.

**Polite to the server.** Requests are rate-limited and cached per user, and the server only
fetches what you ask for. Course material is never shared between users, since some courses
forbid redistribution.

**No hosted version for now.** A hosted service would need students to hand their OLAT
session to a third party, which UZH's IT regulations and the SWITCH edu-ID terms of use do
not allow. The design for an operator-blind hosted mode (confidential computing with
attested key release) is parked until that changes, for example if UZH enables OpenOLAT's
built-in MCP endpoint.

**Phone without the server.** When the laptop is off, OLAT's own subscription emails,
forwarded from UZH mail to a mailbox your assistant can read, cover "what's new". This is
setup, not code: see [docs/phone.md](docs/phone.md).

## Development

Requires [uv](https://docs.astral.sh/uv/) and Python 3.12 or newer.

```sh
uv sync
uv run ruff check
uv run ruff format --check
uv run mypy
uv run pytest --cov
```

CI runs the same checks on every push and pull request, on Python 3.12 and 3.13, and fails
on any lint finding, formatting difference, type error, failing test or coverage below 80%.
Ruff runs with every rule enabled and mypy runs in strict mode; exceptions are listed in
`pyproject.toml` with a reason.

Tests never contact lms.uzh.ch. Tests that need a real signed-in session are marked `live`,
are skipped by default, and can be run locally with `uv run pytest -m live`.

## License

Apache License 2.0. See [LICENSE](LICENSE).
