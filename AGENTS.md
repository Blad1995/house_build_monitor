# Agent notes

## Layers

- `src/models` — Pydantic domain types for invoices and line items.
- `src/database` — SQLAlchemy tables, SQLite connection, and DB-to-domain conversion.
- `src/cli.py` — Typer entrypoint (commands not implemented yet).

Map SQLAlchemy rows to domain models only in `src/database/converter.py`. Other code must not build Pydantic invoices from ORM rows directly.

The database layer does not compute price with VAT. It does not check that subitem prices sum to the invoice net.

## Database

- Engine URL defaults to `sqlite:///data/house.db`.
- Override with `HOUSE_BUILD_MONITOR_DATABASE_URL`.
- Apply migrations: `uv run alembic upgrade head`
- New revision (when models change): `uv run alembic revision --autogenerate -m "message"`

Alembic prepends `src` on `sys.path`, so imports use `database` and `models`.