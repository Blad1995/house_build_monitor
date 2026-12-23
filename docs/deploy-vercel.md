# Deploy on Vercel

One Vercel project serves the Next.js UI (`frontend/`) and the FastAPI API (repository root) using [Vercel Services](https://vercel.com/docs/services). Public `/api/*` requests are routed to FastAPI with the `/api` prefix stripped, matching the local Caddy proxy.

The coordinator creates the Vercel project and runs the first deploy. This repository only ships configuration and documentation.

## Prerequisites

- Vercel team linked to the GitHub repository
- Vercel Postgres (or another Postgres) attached to the project
- Alembic migrations applied on deploy (configured via `[tool.vercel.scripts]` in `pyproject.toml`)

## Required environment variables

Set these on the Vercel project for **Production** (and Preview if previews should require login).

| Variable | Required | Description |
| --- | --- | --- |
| `HOUSE_BUILD_MONITOR_ENVIRONMENT` | Yes | Set to `production` so login is required for the API and UI. |
| `HOUSE_BUILD_MONITOR_SESSION_SECRET` | Yes | At least 16 characters. Signs session cookies. Never commit this value. |
| `DATABASE_URL` or `HOUSE_BUILD_MONITOR_DATABASE_URL` | Yes | Postgres connection string for the deployed database. `HOUSE_BUILD_MONITOR_DATABASE_URL` wins when both are set. |

Vercel Postgres typically injects `DATABASE_URL` as `postgresql://…`. The app accepts `postgresql://`, `postgresql+psycopg://`, and `postgresql+asyncpg://` and normalizes them for SQLAlchemy and Alembic.

Example (values from the dashboard, not literals to copy):

```
HOUSE_BUILD_MONITOR_ENVIRONMENT=production
HOUSE_BUILD_MONITOR_SESSION_SECRET=<random string, 16+ chars>
DATABASE_URL=postgresql://…
```

`API_INTERNAL_URL` is **not** set manually. The `web` service binding in `vercel.json` injects the internal URL of the `api` service for Next.js middleware session checks.

## Local commands (unchanged)

- Docker Compose + SQLite: `docker compose up --build`
- Hybrid dev: API on the host, `frontend` with Bun, optional `deploy/Caddyfile.local`
- Migrations against any URL: `uv run alembic upgrade head`

## First user after deploy

From a machine that can reach the database (local shell with the same `DATABASE_URL`, or a one-off Vercel command if you add one later):

```bash
uv run house-build-monitor user create YOUR_USERNAME
```

## Limitations on Vercel

- **Photo files** use `HOUSE_BUILD_MONITOR_MEDIA_ROOT` (default `data/media`) on the local filesystem. Serverless function storage is ephemeral; uploaded photos are not durable across invocations unless you later add blob storage.
- **Python 3.14** is pinned in `.python-version`; confirm the Vercel Python runtime supports 3.14 for your account.
- **Vercel Services** multi-service projects may have platform constraints on Hobby; verify Services are enabled for team `blad1995` when linking the project.