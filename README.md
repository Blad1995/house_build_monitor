# house-build-monitor

Local CLI for house build tracking and expense invoices.

## Setup

1. `uv sync --group dev`
2. `uv run pre-commit install`
3. `uv run alembic upgrade head`

After you change `src/cli.py`, reinstall the package so the entrypoint picks up changes: `uv sync --reinstall-package house-build-monitor`.

SQLite file: `data/house.db` (gitignored). Override URL with `HOUSE_BUILD_MONITOR_DATABASE_URL`.

## Commands

- `uv run house-build-monitor --help`
- `uv run house-build-monitor invoice add --category ... --vat-rate ... [--price ... | --line LABEL:PRICE ...]`
- `uv run house-build-monitor invoice list`
- `uv run house-build-monitor invoice show ID`
- `uv run house-build-monitor invoice update ID [options]`
- `uv run house-build-monitor invoice delete ID`
- `uv run house-build-monitor line add INVOICE_ID --label ... --price ...`
- `uv run house-build-monitor line update LINE_ID [--label ...] [--price ...]`
- `uv run house-build-monitor line delete LINE_ID`
- `uv run alembic upgrade head`
- `uv run alembic revision --autogenerate -m "message"`

See [AGENTS.md](AGENTS.md) for layer layout and database rules.