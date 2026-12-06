# Agent notes

## Layers

- `src/models` — Pydantic domain types for invoices and line items.
- `src/database` — SQLAlchemy tables, SQLite connection, and DB-to-domain conversion.
- `src/services` — Domain logic; invoice CRUD and net/VAT rules live in `src/services/invoices.py`.
- `src/cli.py` — Typer entrypoint for expense commands.

Map SQLAlchemy rows to domain models only in `src/database/converter.py`. Other code must not build Pydantic invoices from ORM rows directly.

The database layer does not compute price with VAT. It does not check that subitem prices sum to the invoice net.

`src/services/invoices.py` sets invoice `price_without_vat` from line prices when any line exists, calculates price with VAT for callers (`price_with_vat`), and does not store gross amounts in the database.

## Database

- Engine URL defaults to `sqlite:///data/house.db`.
- Override with `HOUSE_BUILD_MONITOR_DATABASE_URL`.
- Apply migrations: `uv run alembic upgrade head`
- New revision (when models change): `uv run alembic revision --autogenerate -m "message"`

Alembic prepends `src` on `sys.path`, so imports use `database` and `models`.

## Code style

- Do not add single-statement wrapper functions (for example a helper that only prints one message). Inline that code at the call site. Keep user-facing text specific to the command or workflow step.
- Docstrings use NumPy convention: state the business outcome on the first line. Add Parameters, Returns, and Raises only when they clarify the contract beyond the signature.

## Prototype

This project is a prototype. Automated tests are not required for now.