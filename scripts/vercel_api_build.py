"""Vercel API service build step: guard database URL, then run Alembic."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

_REPO_ROOT = Path(__file__).resolve().parents[1]
_SRC_ROOT = _REPO_ROOT / "src"


def _on_vercel() -> bool:
    return bool(os.environ.get("VERCEL") or os.environ.get("VERCEL_ENV"))


def _configured_database_url() -> str | None:
    for key in ("HOUSE_BUILD_MONITOR_DATABASE_URL", "DATABASE_URL"):
        value = os.environ.get(key, "").strip()
        if value:
            return value
    return None


def _require_postgres_for_vercel_build() -> None:
    if not _on_vercel():
        return
    if _configured_database_url() is None:
        print(
            "Vercel API build: set DATABASE_URL or HOUSE_BUILD_MONITOR_DATABASE_URL "
            "to a Postgres connection string before migrations run.",
            file=sys.stderr,
        )
        raise SystemExit(1)
    if str(_SRC_ROOT) not in sys.path:
        sys.path.insert(0, str(_SRC_ROOT))
    from settings import Settings

    settings = Settings()
    if settings.is_sqlite_database_url:
        print(
            "Vercel API build: refusing to migrate SQLite; configure Postgres via DATABASE_URL.",
            file=sys.stderr,
        )
        raise SystemExit(1)
    if not settings.is_postgres_database_url:
        print(
            f"Vercel API build: unsupported database_url {settings.database_url!r}.",
            file=sys.stderr,
        )
        raise SystemExit(1)


def main() -> None:
    _require_postgres_for_vercel_build()
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=_REPO_ROOT,
        check=True,
    )


if __name__ == "__main__":
    main()