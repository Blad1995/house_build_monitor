# Agent notes

## Layers

- `src/models` — Pydantic domain types for invoices and line items.
- `src/database` — SQLAlchemy tables, SQLite connection, and DB-to-domain conversion.
- `src/services` — Domain logic; invoice CRUD and net/VAT rules live in `src/services/invoices.py`.
- `src/api` — FastAPI HTTP layer; routes call `src/services/invoices.py`, map responses in `src/api/schemas.py`, and do not build domain invoices from ORM rows.
- `src/cli.py` — Typer entrypoint for expense commands.
- `frontend/` — Next.js (Bun, TypeScript, Tailwind) dashboard UI. Browser entry is Caddy on port 8080; `/api/*` proxies to FastAPI. The UI must not encode domain invoice/VAT rules—only call the HTTP API and map DTOs from `src/api/schemas.py`. Next.js middleware calls FastAPI `GET /auth/session` server-side via `API_INTERNAL_URL` (default `http://127.0.0.1:8000`; Compose sets `http://api:8000` on the `web` service). Browser code still uses relative `/api` paths only.

## Authentication

- Users are created only with `uv run house-build-monitor user create USERNAME` (password via hidden prompt).
- Login sets an httpOnly `session` cookie, signed once at login, with a **one-hour** lifetime (`Max-Age=3600`).
- `POST /auth/login`, `POST /auth/logout`, and `GET /auth/session` live on the auth router. Invoice, line, supplier, and equipment routers depend on `require_user` in `src/api/deps.py`.
- When `HOUSE_BUILD_MONITOR_ENVIRONMENT` is `local` (the default), the API skips auth and the UI does not redirect to `/login`. Docker Compose sets `sandbox` on `api`, which requires login and a `HOUSE_BUILD_MONITOR_SESSION_SECRET` of at least 16 characters.

The runtime uses SQLAlchemy asyncio (`sqlalchemy[asyncio]`, `aiosqlite` for SQLite, `psycopg` for PostgreSQL). `database.connection.session_manager` owns the async engine and session factory for the API and CLI. Alembic keeps the sync URL from `database_url()`.

`GET` routes depend on `get_db_connection` in `src/api/deps.py`. That dependency does not commit. `POST`, `PATCH`, and `DELETE` routes depend on `get_db_transaction`. That dependency commits the whole request once. Routes and invoice services are `async def` and use `AsyncSession`. `price_with_vat` is computed in response mapping. It is not stored.

Map SQLAlchemy rows to domain models only in `src/database/converter.py`. Other code must not build Pydantic invoices from ORM rows directly.

The database layer does not compute price with VAT. It does not check that subitem prices sum to the invoice net.

`src/services/invoices.py` sets invoice `price_without_vat` from line prices when any line exists, calculates price with VAT for callers (`price_with_vat`), and does not store gross amounts in the database.

## Configuration

- `src/settings.py` — Pydantic Settings (`pydantic-settings`); env prefix `HOUSE_BUILD_MONITOR_`.
- Database URL, API host, and API port load from environment or `.env`. The URL must be SQLite (`sqlite://` or `sqlite+aiosqlite://`) or PostgreSQL (`postgresql://`, `postgresql+psycopg://`, or `postgresql+asyncpg://`).
- `HOUSE_BUILD_MONITOR_LOG_LEVEL` (default `INFO`) and `HOUSE_BUILD_MONITOR_ENVIRONMENT` (`local`, `sandbox`, or `production`; default `local`). `local` uses human/color stderr logs; other values use JSON.

## Logging

- Configure logging only in `src/logging_setup.py` via `configure_logging()`. API (`api.app`) and CLI (`cli` callback) call it at startup.
- Application code uses `from loguru import logger`. Do not use `print` in `src/`.
- Stdlib and uvicorn logs are intercepted into Loguru. Uvicorn runs with `log_config=None`.
- Use structured event names in log messages (for example `get_invoice.not_found`, `create_invoice.created`). Bind ids at the start of each API handler with `log = logger.bind(invoice_id=...)`.
- Log ids and error types at boundaries. Do not log money amounts, notes, or request bodies.
- Alembic keeps stdlib logging from `alembic.ini`; do not route migrations through Loguru unless you change that on purpose.

## Database

- Engine URL defaults to `sqlite:///data/house.db` (`settings.DEFAULT_SQLITE_URL`).
- Override with `HOUSE_BUILD_MONITOR_DATABASE_URL`. For PostgreSQL use `postgresql+psycopg://...`, then `uv run alembic upgrade head` on an empty database. Changing engines does not migrate the SQLite file or `data/media`.
- Sync tooling uses `get_settings().sync_database_url()`; the runtime uses `async_database_url()`.
- SQLite enables `PRAGMA foreign_keys=ON` on connect. PostgreSQL enforces foreign keys by default.
- Apply migrations: `uv run alembic upgrade head`
- New revision (when models change): `uv run alembic revision --autogenerate -m "message"`

Alembic prepends `src` on `sys.path`, so imports use `database` and `models`.

## Code style

- Prefer named arguments at call sites when the meaning is not obvious from position alone—for example `function(a=5, b=3)` instead of `function(5, 3)`. This applies to constructors, factories, and service calls with multiple parameters; use positional args only when the API is a single obvious argument or idiomatic (`len(x)`, `str(thing)`).
- Prefer typed models over plain dictionaries. Avoid `model_dump()`, dict payloads, and `model_validate` when you can construct the model directly with named fields (`cls(a=..., b=...)`).
- Mappers such as `InvoiceResponse.from_invoice(saved)` must build the response (and nested models) that way, not via an intermediate dict.
- Prefer a conditional expression when a value is either a mapped object or `None`, for example `supplier = SupplierResponse.from_supplier(invoice.supplier) if invoice.supplier is not None else None`.
- Do not add single-statement wrapper functions (for example a helper that only prints one message). Inline that code at the call site. Keep user-facing text specific to the command or workflow step.
- Docstrings use NumPy convention: state the business outcome on the first line. Add Parameters, Returns, and Raises only when they clarify the contract beyond the signature.

## Tests

Integration tests live under `tests/integration`. They use an in-memory SQLite database and refuse `data/house.db`.