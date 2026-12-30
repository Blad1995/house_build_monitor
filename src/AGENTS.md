# Python backend (agents)

## Layers

| Path | Role |
| --- | --- |
| `models/` | Pydantic domain types |
| `database/` | SQLAlchemy tables, connection, ORM-to-domain in `converter.py` only |
| `services/` | Domain logic (invoice net/VAT, CRUD) |
| `api/` | FastAPI routes; call services; map `api/schemas.py` |
| `cli.py` | Typer CLI; `@app.callback` runs Alembic `upgrade head` before subcommands |

## Invariants

- Map database rows to domain models only in `database/converter.py`.
- Photo media stores one object per photo (`original_key`). `GET /photos/{id}/display` encodes a JPEG from that object on a CPU thread pool and does not write a second file.
- `GET` handlers use `get_db_connection` in `api/deps.py` (no commit). `POST`, `PUT`, `PATCH`, and `DELETE` use `get_db_transaction` (one commit per request).
- Routes and services are `async def` with `AsyncSession`.
- `price_with_vat` is computed in API response mapping. It is not stored.
- The database layer does not compute VAT or validate line sums. Services own money rules.
- Configuration lives in `settings.py` with env prefix `HOUSE_BUILD_MONITOR_`.
- Async engine and sessions: `database.connection.session_manager`.

## HTTP API

Routers mount on the app in `api/app.py` with no global prefix. Swagger is at `/ui` on the API process. Through Caddy the browser uses `/api/...` (prefix stripped before FastAPI).

| Module | Prefix / paths |
| --- | --- |
| `api/auth.py` | `/auth/*` |
| `api/invoices.py` | `/invoices/*` |
| `api/lines.py` | `/invoices/{id}/lines`, `/lines/{line_id}` |
| `api/suppliers.py` | `/suppliers/*` |
| `api/equipment.py` | `/equipment/*` |
| `api/budgets.py` | `/budget/*` |
| `api/mortgages.py` | `/mortgages/*` |
| `api/schedule.py` | `/schedule/*` |
| `api/photos.py` | `/photos/*` |
| `api/floor_coverings.py` | `/floor-coverings/*` |
| `api/plans.py` | `/plans/*` |
| `api/app.py` | `GET /health` (200 when `invoices` exists; 503 `Database schema is not ready` otherwise); `run()` runs Alembic `upgrade head` before uvicorn |

Handlers map requests and responses through `api/schemas.py`. Routes do not build domain models from ORM rows.

Money fields in JSON are decimal strings, not JavaScript numbers.

## Logging

Use Loguru (`from loguru import logger`). Configure logging only in `logging_setup.py`. API and CLI call `configure_logging()` at startup. Do not use `print` in `src/`. Do not log money amounts, notes, or request bodies. Alembic keeps stdlib logging from `alembic.ini`.

## Code style

- Use named arguments when positional meaning is unclear.
- Prefer typed models over dicts. Avoid `model_dump()` / `model_validate()` when you can construct models with named fields.
- Build response mappers (for example `InvoiceResponse.from_invoice`) directly, not through an intermediate dict.
- Use a conditional for mapped object or `None`: `SupplierResponse.from_supplier(x) if x is not None else None`.
- Do not add single-statement wrapper functions. Inline at the call site.
- Docstrings use NumPy style: business outcome on the first line. Add Parameters / Returns / Raises only when the signature is not enough.

## Database migrations

`database/schema.py` exposes `upgrade_schema()` (Alembic `upgrade head` via `alembic.ini` at the repo root). `api.app.run()` and the CLI `@app.callback` call it before serving or subcommands. Tests import `api.app` without running upgrades; integration tests use in-memory SQLite with `create_all`.

See [alembic/AGENTS.md](../alembic/AGENTS.md).