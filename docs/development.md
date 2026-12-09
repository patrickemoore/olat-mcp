# Development

Requires [uv](https://docs.astral.sh/uv/) and Python 3.12 or newer.

```sh
uv sync --all-extras
uv run ruff check
uv run ruff format --check
uv run mypy
uv run pytest --cov
```

```sh
uv run vulture          # dead code
uv run deptry src       # unused or undeclared dependencies
```

CI runs all of these on every push and pull request, on Python 3.12 and 3.13, plus
`tofu fmt`, `tofu validate` and `tflint` on `infra/` and a container build with a smoke test.
It fails on any lint finding, formatting difference, type error, failing test, dead code,
unused dependency, or branch coverage below 90%. Ruff runs with every rule enabled and mypy
runs in strict mode; the few exceptions are listed in `pyproject.toml` with a reason.
To keep modules small, files may have at most 100 lines and functions at most 20
(`scripts/check_size.py`). Commits are checked too: every commit must be authored and
committed by the maintainer and carry no trailers.
Dependabot keeps actions, Python packages, the base image and the Google provider current.
Every push to `main` and every version tag publishes the container image to
`ghcr.io/patrickemoore/olat-mcp`.

Tests never contact lms.uzh.ch. End-to-end tests in `tests/e2e/` run the real client
against a fake lms.uzh.ch (`tests/fake_olat/`) that mimics one student account: the
`window.name` reload page, course menus with collapsed branches, folder downloads, forum
threads and the personal feeds. Its pages are synthetic, with made-up names and ids, so no
personal data ends up in this public repository. The fake site fails a test on any request
the real client should never send, such as a GET to a component URL or an event off the
read-only allow-list.

Tests that need a real signed-in session are marked `live`, are skipped by default, and can
be run locally with `uv run pytest -m live`. `scripts/live_smoke.py` runs every client call
once against your own account (the session from `olat-mcp login`, or a `JSESSIONID` in
`OLAT_JSESSIONID`) and prints a short report to compare with what the browser shows.
