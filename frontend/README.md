# House build monitor — web UI

Next.js App Router frontend for the house build monitor. Uses Bun for install and scripts.

## Scripts

- `bun install` — install dependencies
- `bun run dev` — dev server on port 3000 (Turbopack)
- `bun run build` — production build
- `bun run start` — production server on port 3000

## How to open the app

Use Caddy as the browser entry so UI and API share one origin:

- **Docker Compose (from repo root):** `docker compose up --build` then open `http://localhost:8080`
- **Local dev with hot reload:** run API, run `bun run dev` in this folder, then run Caddy with `deploy/Caddyfile.local` (see root `README.md`)

Do not point browser `fetch` at `http://localhost:8000` directly. Use paths under `/api`, which Caddy forwards to FastAPI.