# Frontend (agents)

Next.js App Router UI in `frontend/`. Bun for install and scripts. Business logic stays in Python `src/`; the browser calls the API and renders forms.

## Stack

Next.js (App Router), TypeScript, Tailwind CSS v4, Bun. Browser entry is Caddy on port 8080 locally; `/api/*` proxies to FastAPI with the `/api` prefix stripped. On Vercel, `vercel.json` rewrites `/api/*` to the `api` service the same way. There is no `src/middleware.ts` (Vercel Services does not support Edge middleware).

## HTTP in the browser

- Use relative `/api/...` URLs or helpers in `src/lib/api.ts`. Do not hard-code `http://localhost:8000` in client code.
- Money fields in JSON are decimal strings. Map types from `src/api/schemas.py` (via `src/lib/` modules). Do not compute invoice VAT or net-from-lines in the UI.
- **App shell auth** (`src/app/(app)/layout.tsx` via `src/lib/session-gate.ts`) calls FastAPI at `API_INTERNAL_URL` with the request `Cookie` header on the Node.js runtime when app login is enabled. Set `HOUSE_BUILD_MONITOR_DISABLE_APP_LOGIN=true` on Vercel deploys (platform Deployment Protection). It does not use `/api`.

## Layout

| Path                                          | Role                                                      |
| --------------------------------------------- | --------------------------------------------------------- |
| `src/app/`                                    | Routes (`(app)/` for main shell; `/login` outside it)     |
| `src/components/`                             | UI components                                             |
| `src/components/plans/`                       | Floor-plan editor; server persistence via `src/lib/plans.ts` and `/plans` API |
| `src/lib/api.ts`                              | Shared fetch helpers to `/api`                            |
| `deploy/Caddyfile` / `deploy/Caddyfile.local` | Compose and local proxy config                            |

Local scripts: see [README.md](README.md).
