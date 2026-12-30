# Frontend (agents)

Next.js App Router UI in `frontend/`. Bun for install and scripts. Business logic stays in Python `src/`; the browser calls the API and renders forms.

## Stack

Next.js (App Router), TypeScript, Tailwind CSS v4, Bun. Browser entry is Caddy on port 8080; `/api/*` proxies to FastAPI with the `/api` prefix stripped.

## HTTP in the browser

- Use relative `/api/...` URLs or helpers in `src/lib/api.ts`. Do not hard-code `http://localhost:8000` in client code.
- Money fields in JSON are decimal strings. Map types from `src/api/schemas.py` (via `src/lib/` modules). Do not compute invoice VAT or net-from-lines in the UI.
- **Middleware** (`src/middleware.ts`) calls FastAPI at `API_INTERNAL_URL` with the request `Cookie` header. It does not use `/api`. It gates on `required` and `username` only, not `has_users`.

## Authentication

- Client helpers use `/api/auth/*`. `GET /api/auth/session` includes `has_users` (whether any account exists). Login shows a CLI hint when `required` is true and `has_users` is false. No registration UI.
- Local (`HOUSE_BUILD_MONITOR_ENVIRONMENT=local`): auth not required; session still reports real `has_users`.

## Sidebar health

`ApiHealthStatus` in the app sidebar calls `GET /api/health`. It shows **Connected** only for `{"status":"ok"}`. HTTP `503` with detail `Database schema is not ready` shows **Database not ready**. Other failures show **Not reachable**.

## Layout

| Path                    | Role                                                                          |
| ----------------------- | ----------------------------------------------------------------------------- |
| `src/app/`              | Routes (`(app)/` for main shell; `/login` outside it)                         |
| `src/components/`       | UI components                                                                 |
| `src/components/plans/` | Floor-plan editor; server persistence via `src/lib/plans.ts` and `/plans` API. Rooms are click-inside closed wall loops stored as seed + covering_id; floor fills tile at covering tile_width/height mm in 2D and 3D; covering library is `/floor-coverings`; 3D still has a session-only default floor color for exterior/uncovered. `cupboard-overhead` hangs on the wall face (`sitsOnWallFace` / `matchWallThickness: false`) with catalog depth. `cupboard-tall` is floor-to-ceiling (2500 mm). `heightMm` is elevation above the floor. Oven and microwave snap into overlapping cupboards (oven at 720 mm in a tall cupboard; microwave at 1400 mm in tall or overhead, 900 mm on a base worktop). Non-overlay objects paint low-to-high. An object that overlaps a lower object is dashed. View 3D is a full-screen overlay on `/plans` (orbit-only) with a Wireframe/Filled toggle (default Filled) and a session-only floor color picker; filled mode uses Lambert meshes with edge lines; nearby walls fade by camera distance; objects stay opaque except shower and window glass; body heights use catalog `defaultBodyHeightMm`, walls extrude to 2500 mm; no extra wall/object API fields; door and window openings split 3D wall boxes at view time (2D walls stay uncut); hinged doors show a 90° open leaf; pocket doors are holes only; windows add a frame, sill, mullion, and glass (sliding panes sit on offset tracks); kitchen cupboards, overheads, tall cupboards, fridge, stove, oven, microwave, dishwasher, and sink use composed carcass/door/hob/basin parts; wardrobe and bookshelf use doors or open leaves with shelves; U-stairs render as two flights of treads, risers, stringers, posts, and a landing; chairs, office chairs, couches, shower, bath, toilet, tables, beds, bunk beds, children's furniture, plants, and TVs use composed 3D parts instead of a single bounding box; shower walls are transparent glass with a tray, posts, and a shower head. |
| `src/lib/api.ts` | Shared fetch helpers to `/api` |
| `deploy/Caddyfile` / `deploy/Caddyfile.local` | Compose and local proxy config |

The `(app)` shell wraps `TooltipProvider` so collapsed sidebar labels share one hover delay.

Local scripts: see [README.md](README.md).
