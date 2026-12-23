# Deploy on Vercel

One Vercel project serves the Next.js UI (`frontend/`) and the FastAPI API (repository root) using [Vercel Services](https://vercel.com/docs/services). `vercel.json` sets `"framework": "nextjs"` on the `web` service and `"framework": "fastapi"` on the `api` service so detection does not conflict with the root `Dockerfile` (Container). The API `entrypoint` is `src.api.app:app` (`src/api/app.py` in the repo layout). Public `/api/*` requests hit the `api` service rewrite in `vercel.json` (`/api/:path*` with a `request.path` transform to `/:path*`), so FastAPI sees the same unprefixed paths as behind local Caddy `handle_path /api/*`.

The coordinator creates the Vercel project and runs the first deploy. This repository only ships configuration and documentation.

## Authentication on Vercel

Use **[Vercel Deployment Protection](https://vercel.com/docs/security/deployment-protection)** (SSO, password, or trusted IPs) for who can open the site. Vercel Services cannot run Next.js **Edge** `middleware.ts`, so the built-in app login is turned off in production deploys.

Set `HOUSE_BUILD_MONITOR_DISABLE_APP_LOGIN=true` on **both** the `web` and `api` services (project environment variables apply to the whole project). With that flag:

- FastAPI `/auth/session` returns `required: false` and protected API routes do not require a session cookie.
- The Next.js app shell (`src/app/(app)/layout.tsx`) does not redirect to `/login`.

Local and Docker Compose behavior is unchanged: no `DISABLE_APP_LOGIN`, sandbox/production-style login still applies outside `local`, and the app shell enforces sessions the same way as before (Node.js session gate in the `(app)` layout, not Edge middleware).

## Prerequisites

- Vercel team linked to the GitHub repository
- Vercel Postgres (or another Postgres) attached to the project
- Alembic migrations on deploy via `scripts/vercel_api_build.py` (`[tool.vercel.scripts]` in `pyproject.toml`). **Production** builds fail if `DATABASE_URL` / `HOUSE_BUILD_MONITOR_DATABASE_URL` is missing or points at SQLite. Preview builds without a Postgres URL skip migrations so PR deploys can still build.

## Required environment variables

Set these on the Vercel project for **Production** (and Preview if previews should match production auth).

| Variable | Required | Description |
| --- | --- | --- |
| `HOUSE_BUILD_MONITOR_ENVIRONMENT` | Yes | Set to `production` (Blob storage, secure cookies, etc.). |
| `HOUSE_BUILD_MONITOR_DISABLE_APP_LOGIN` | Yes | Set to `true` so platform Deployment Protection is the only gate. |
| `HOUSE_BUILD_MONITOR_SESSION_SECRET` | Yes | At least 16 characters (still validated in production). Never commit this value. |
| `DATABASE_URL` or `HOUSE_BUILD_MONITOR_DATABASE_URL` | Yes | Postgres connection string for the deployed database. |
| `DATABASE_URL_DATABASE_URL`, `DATABASE_URL_POSTGRES_URL` | If Neon | Vercel Neon integration often sets these instead of plain `DATABASE_URL`. Resolution order: `HOUSE_BUILD_MONITOR_DATABASE_URL`, then `DATABASE_URL`, then `DATABASE_URL_DATABASE_URL`, then `DATABASE_URL_POSTGRES_URL`. `postgres://` and `postgresql://` are accepted. |

Vercel Postgres typically injects `DATABASE_URL` as `postgresql://…`. The app accepts `postgresql://`, `postgresql+psycopg://`, and `postgresql+asyncpg://` and normalizes them for SQLAlchemy and Alembic.

Example (values from the dashboard, not literals to copy):

```
HOUSE_BUILD_MONITOR_ENVIRONMENT=production
HOUSE_BUILD_MONITOR_DISABLE_APP_LOGIN=true
HOUSE_BUILD_MONITOR_SESSION_SECRET=<random string, 16+ chars>
DATABASE_URL=postgresql://…
```

`API_INTERNAL_URL` is **not** set manually. The `web` service binding in `vercel.json` injects the internal URL of the `api` service for optional session checks when app login is enabled.

## Local commands (unchanged)

- Docker Compose + SQLite: `docker compose up --build`
- Hybrid dev: API on the host, `frontend` with Bun, optional `deploy/Caddyfile.local`
- Migrations against any URL: `uv run alembic upgrade head`

## First user after deploy

Only needed if you turn app login back on or use `/auth/login` manually. From a machine that can reach the database:

```bash
uv run house-build-monitor user create YOUR_USERNAME
```

## Photo storage (Vercel Blob)

In **production**, photo bytes are stored in a **private** Vercel Blob store (`VercelBlobObjectStorage`). In **local** and **sandbox**, files stay under `HOUSE_BUILD_MONITOR_MEDIA_ROOT` (default `data/media`). Database keys and browser URLs (`/api/photos/{id}/display`, `/file`) are unchanged.

Create and connect a private Blob store to the project in the Vercel dashboard (this repository does not create the store). Typical env vars when connected:

| Variable | Purpose |
| --- | --- |
| `BLOB_STORE_ID` | Connected store (with OIDC on Vercel) |
| `VERCEL_OIDC_TOKEN` | Issued on Vercel deployments |
| `BLOB_READ_WRITE_TOKEN` | Optional; use for local `vercel env pull` testing against a dev store |

Uploads still go through `POST /api/photos` (server upload). Very large files may hit function payload limits; see [Vercel Blob server upload](https://vercel.com/docs/vercel-blob/server-upload).

## Limitations on Vercel

- **Python 3.14** is pinned in `.python-version`; confirm the Vercel Python runtime supports 3.14 for your account.
- **Vercel Services** multi-service projects may have platform constraints on Hobby; verify Services are enabled for team `blad1995` when linking the project.
- **No Edge middleware** in this project’s `frontend/` tree: Services builds reject Edge middleware; use Deployment Protection plus `HOUSE_BUILD_MONITOR_DISABLE_APP_LOGIN` instead of relocating login into Edge.