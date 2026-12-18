# Agent notes

| Path | Agent doc |
| --- | --- |
| `src/` (Python API, CLI, domain) | [src/AGENTS.md](src/AGENTS.md) |
| `frontend/` | [frontend/AGENTS.md](frontend/AGENTS.md) |
| Alembic | [alembic/AGENTS.md](alembic/AGENTS.md) |

Integration tests live under `tests/integration`. They use in-memory SQLite and refuse `data/house.db`.

## Maintain these docs

Keep agent docs short and accurate. Update them in the same change when behavior or layout shifts. Reference only docs tracked in this repository.

- **This file** — Index only. Cross-repo facts every session needs (for example the test DB guard). Do not add backend, API, or product rules here.
- **`src/AGENTS.md`** — Python layers, invariants, HTTP route map, logging, and code style. Edit when you add routers, deps, or backend conventions.
- **`frontend/AGENTS.md`** — Browser stack, `/api` usage, and UI layout. Edit when routes, proxy behavior, or frontend conventions change.
- **`alembic/AGENTS.md`** — Migration commands and Alembic-specific notes. Edit when migration workflow changes.

Put product and domain decisions outside these files. Put mechanical facts agents need to edit code in the closest doc on the table above. Remove stale lines when you move or delete a feature.