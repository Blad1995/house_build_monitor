#!/usr/bin/env bash
# Local production-config smoke test (Postgres URL, API health/session, Next.js home).
# Not run in CI; used to validate Vercel-oriented settings before deploy.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

export PATH="${HOME}/.local/bin:${PATH}"

: "${DATABASE_URL:?Set DATABASE_URL to a Postgres URL}"
export HOUSE_BUILD_MONITOR_ENVIRONMENT=production
export HOUSE_BUILD_MONITOR_SESSION_SECRET="${HOUSE_BUILD_MONITOR_SESSION_SECRET:-proof-session-secret-min16}"
export API_INTERNAL_URL="${API_INTERNAL_URL:-http://127.0.0.1:8000}"

echo "== Settings (database backend) =="
uv run python -c "
from settings import get_settings
s = get_settings()
print('environment', s.environment.value)
print('database_backend', s.database_backend)
print('async_database_url', s.async_database_url().split('@')[-1])
"

echo "== Alembic upgrade =="
uv run alembic upgrade head

API_PID=""
WEB_PID=""
cleanup() {
  [[ -n "${API_PID}" ]] && kill "${API_PID}" 2>/dev/null || true
  [[ -n "${WEB_PID}" ]] && kill "${WEB_PID}" 2>/dev/null || true
}
trap cleanup EXIT

echo "== Start API =="
uv run house-build-monitor-api &
API_PID=$!
for _ in $(seq 1 30); do
  if curl -sf "http://127.0.0.1:8000/health" >/dev/null; then break; fi
  sleep 0.5
done

echo "== API /health =="
curl -sf "http://127.0.0.1:8000/health"

echo
echo "== API /auth/session (production, no cookie) =="
curl -sf "http://127.0.0.1:8000/auth/session"

echo
echo "== Build and start Next.js (frontend/) =="
cd frontend
if ! command -v bun >/dev/null 2>&1; then
  curl -fsSL https://bun.sh/install | bash
  export PATH="${HOME}/.bun/bin:${PATH}"
fi
bun install --frozen-lockfile
bun run build
PORT=3456 HOSTNAME=127.0.0.1 bun run start &
WEB_PID=$!
cd "$ROOT"
for _ in $(seq 1 60); do
  if curl -sf "http://127.0.0.1:3456/login" >/dev/null; then break; fi
  sleep 0.5
done

echo "== Frontend /login (HTTP status) =="
curl -s -o /dev/null -w "%{http_code}\n" "http://127.0.0.1:3456/login"

echo "== Done =="