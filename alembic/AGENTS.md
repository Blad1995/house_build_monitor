# Alembic (agents)

Read when you change SQLAlchemy models or database schema.

## Commands

Apply migrations:

```bash
uv run alembic upgrade head
```

Create a revision after model changes:

```bash
uv run alembic revision --autogenerate -m "short message"
```

## Imports and URLs

- Alembic prepends `src` on `sys.path`. Imports use `database` and `models`.
- Sync database URL comes from `get_settings().sync_database_url()` (see `alembic/env.py`).
- Runtime API and CLI use `async_database_url()` via `database.connection.session_manager`.

## Engines and files

Default SQLite file: `data/house.db`. Database URL from `HOUSE_BUILD_MONITOR_DATABASE_URL`, `DATABASE_URL`, or Neon `DATABASE_URL_DATABASE_URL` / `DATABASE_URL_POSTGRES_URL` (in that precedence). Accepted PostgreSQL URL forms: `postgresql://`, `postgresql+psycopg://`, `postgresql+asyncpg://`. Settings normalize sync URLs for Alembic and async URLs for the runtime. Vercel API builds run `scripts/vercel_api_build.py` via `[tool.vercel.scripts]`; production exits non-zero without a Postgres URL, preview skips migrations when unset, then otherwise runs `alembic upgrade head`.

SQLite connections enable `PRAGMA foreign_keys=ON` in `database.connection`. Changing database engine does not copy the SQLite file or `data/media`.

## Logging

Migrations use stdlib logging from `alembic.ini`. They do not use Loguru unless you change that on purpose.