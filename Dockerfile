# syntax=docker/dockerfile:1

FROM ghcr.io/astral-sh/uv:python3.14-bookworm-slim AS base

WORKDIR /app

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PATH="/app/.venv/bin:$PATH"

FROM base AS runtime

COPY pyproject.toml uv.lock README.md ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-install-project --no-dev

COPY alembic alembic
COPY alembic.ini .
COPY src src

RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev

EXPOSE 8000

CMD ["sh", "-c", "mkdir -p data && uv run alembic upgrade head && uv run house-build-monitor-api"]

FROM runtime AS test

RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --group dev

COPY tests tests

CMD ["uv", "run", "pytest"]