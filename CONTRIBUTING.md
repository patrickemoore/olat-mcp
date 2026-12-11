# Contributing

Open an issue first for anything big. Small fixes can go straight to a pull request.

## Set up

Needs [uv](https://docs.astral.sh/uv/) (Python 3.12+) and Node 22 for `ts/`.

```sh
uv sync --all-extras
uv run ruff check && uv run ruff format --check && uv run mypy
uv run python scripts/check_size.py   # files <= 100 lines, functions <= 20
uv run vulture && uv run deptry src
uv run pytest --cov                   # 90% branch coverage
(cd ts && npm ci && npm run check)
```

CI runs the same checks on every push; all of them must pass. Commits carry no trailers. More in [docs/development.md](docs/development.md).
