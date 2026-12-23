# house-build-monitor

HTTP API, web UI, and CLI for house build tracking and expense invoices. The HTTP API is the source of business rules. The CLI remains for local use.

## Frontend and Docker (recommended local entry)

Prerequisites: [Docker](https://www.docker.com/) with Compose, and optionally [Bun](https://bun.com) for frontend-only development.

From the repository root:

```bash
docker compose up --build
```

Open in the browser:

- App (via Caddy): `http://localhost:8080`
- API health through the proxy: `http://localhost:8080/api/health`
- Swagger UI: `http://localhost:8080/docs`

Caddy listens on **8080** and routes `/` to the Next.js container and `/api/*` to FastAPI (prefix stripped). The `api` service may still expose port 8000 on the host for debugging; prefer the proxy URL when testing the UI.

The Compose stack sets `HOUSE_BUILD_MONITOR_ENVIRONMENT=sandbox`, so the API and UI require login. The `api` service also sets `HOUSE_BUILD_MONITOR_SESSION_SECRET` to a default of `compose-dev-session-secret-min16` when you do not pass one in the environment; use that default only for this private local Compose stack, not for production. The `web` service sets `API_INTERNAL_URL=http://api:8000` so Next.js middleware can read the session cookie against FastAPI inside the Compose network.

Create the first login account (Compose example):

```bash
docker compose exec api uv run house-build-monitor user create YOUR_USERNAME
```

The password is prompted twice and is not passed on the command line. A successful login stores an httpOnly session cookie for **one hour**.

With the default `HOUSE_BUILD_MONITOR_ENVIRONMENT=local` in hybrid dev (API on the host), auth is skipped: no login redirect and invoice routes stay open without a cookie.

### Hybrid local dev (hot reload)

1. API: `uv run house-build-monitor-api` (listens on `127.0.0.1:8000`; runs `alembic upgrade head` on the configured database before serving)
2. UI: `cd frontend && bun install && bun run dev` (port 3000)
3. Caddy on the host: `caddy run --config deploy/Caddyfile.local` (listens on `8080`)

Then open `http://localhost:8080` as above.

You can still run `uv run alembic upgrade head` manually (for example before switching database URLs). A second upgrade is a no-op.

See [frontend/README.md](frontend/README.md) for Bun scripts.

## Setup

1. `uv sync --group dev`
2. Copy `.env.example` to `.env` (or use the defaults in `src/settings.py`)
3. `uv run pre-commit install`
4. Optional: `uv run alembic upgrade head` on an empty database file before first API start. Starting `house-build-monitor-api` or any CLI command applies migrations automatically.

After you change `src/cli.py` or `src/api`, reinstall the package so entrypoints pick up changes: `uv sync --reinstall-package house-build-monitor`.

SQLite file: `data/house.db` (gitignored). Set `HOUSE_BUILD_MONITOR_DATABASE_URL` in `.env` (default `sqlite:///data/house.db`; PostgreSQL is optional — see **Database** below).

## HTTP API

Start the server:

- `uv run house-build-monitor-api` (applies Alembic `upgrade head`, then serves)

Open interactive docs at `http://127.0.0.1:8000/docs`.

Money amounts in JSON are decimal strings (for example `"100.00"`).

### Health

- `GET /health` — `200` with `{"status":"ok"}` when the database can read the `invoices` table (schema ready). `503` with detail `Database schema is not ready` when core tables are missing.

### Authentication

- `POST /auth/login` — body `{ "username", "password" }`; sets the one-hour session cookie on success.
- `POST /auth/logout` — clears the cookie.
- `GET /auth/session` — `{ "required", "username", "has_users" }` for the UI and middleware. `has_users` is whether any login account exists (accounts are created only via CLI).

Outside `local`, protected routes return `401` without a valid cookie.

### Routes

- `GET /health`
- `POST /invoices`
- `GET /invoices`
- `GET /invoices/{invoice_id}`
- `PATCH /invoices/{invoice_id}`
- `DELETE /invoices/{invoice_id}`
- `POST /invoices/{invoice_id}/lines`
- `PATCH /lines/{line_id}`
- `DELETE /lines/{line_id}`

## CLI

- `uv run house-build-monitor user create USERNAME` — create a login account (password prompted).
- `uv run house-build-monitor --help`
- `uv run house-build-monitor invoice add --category ... --vat-rate ... [--price ... | --line LABEL:PRICE ...]`
- `uv run house-build-monitor invoice list`
- `uv run house-build-monitor invoice show ID`
- `uv run house-build-monitor invoice update ID [options]`
- `uv run house-build-monitor invoice delete ID`
- `uv run house-build-monitor line add INVOICE_ID --label ... --price ...`
- `uv run house-build-monitor line update LINE_ID [--label ...] [--price ...]`
- `uv run house-build-monitor line delete LINE_ID`

## Database

The default is SQLite at `data/house.db` (`HOUSE_BUILD_MONITOR_DATABASE_URL=sqlite:///data/house.db`).

To use PostgreSQL instead, set:

`HOUSE_BUILD_MONITOR_DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST:5432/DBNAME`

Then run `uv run alembic upgrade head` on that empty database, or start the API once so it upgrades automatically. Switching engines does not copy the SQLite file or move photo files under `data/media`.

- `uv run alembic upgrade head` (optional if the API or CLI has already upgraded)
- `uv run alembic revision --autogenerate -m "message"`

See [AGENTS.md](AGENTS.md) for layer layout and database rules.