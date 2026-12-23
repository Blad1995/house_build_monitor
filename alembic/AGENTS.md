# Alembic (agents)

Read when you change SQLAlchemy models or database schema.

## Automatic upgrade on start

`database/schema.py` `upgrade_schema()` runs Alembic `upgrade head` using `alembic.ini` at the repository root. It runs when you start `house-build-monitor-api` (`api.app.run()`) and before any CLI subcommand (`cli.py` `@app.callback`). Manual `uv run alembic upgrade head` is still valid; repeating it is a no-op.

## Commands

Apply migrations manually:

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

Default SQLite file: `data/house.db` (`HOUSE_BUILD_MONITOR_DATABASE_URL` overrides). Accepted PostgreSQL URL forms: `postgresql://`, `postgresql+psycopg://`, `postgresql+asyncpg://`. Settings normalize sync URLs for Alembic and async URLs for the runtime.

SQLite connections enable `PRAGMA foreign_keys=ON` in `database.connection`. Changing database engine does not copy the SQLite file or `data/media`.

## Logging

Migrations use stdlib logging from `alembic.ini`. They do not use Loguru unless you change that on purpose.