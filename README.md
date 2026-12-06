# house-build-monitor

Local CLI for house build tracking. This tree is a skeleton. Expense commands are not implemented.

## Setup

1. `uv sync --group dev`
2. `uv run pre-commit install`
3. `uv run alembic upgrade head`

SQLite file: `data/house.db` (gitignored). Override URL with `HOUSE_BUILD_MONITOR_DATABASE_URL`.

## Commands

- `uv run house-build-monitor --help`
- `uv run alembic upgrade head`
- `uv run alembic revision --autogenerate -m "message"`

See [AGENTS.md](AGENTS.md) for layer layout and database rules.