# Both stages must use the same Python version, because the virtualenv is copied across.
ARG PYTHON_VERSION=3.12

FROM ghcr.io/astral-sh/uv:0.13-python${PYTHON_VERSION}-trixie-slim AS build
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /app
COPY pyproject.toml uv.lock README.md LICENSE ./
RUN uv sync --locked --no-dev --extra cloud --no-install-project
COPY src ./src
RUN uv sync --locked --no-dev --extra cloud --no-editable

FROM python:${PYTHON_VERSION}-slim-trixie
RUN useradd --system --uid 10001 app
COPY --from=build --chown=app:app /app/.venv /app/.venv
ENV PATH="/app/.venv/bin:$PATH" PYTHONUNBUFFERED=1
USER app
ENTRYPOINT ["olat-mcp"]
