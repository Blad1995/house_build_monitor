"""Vercel API service build step: guard database URL, then run Alembic."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

_REPO_ROOT = Path(__file__).resolve().parents[1]
_SRC_ROOT = _REPO_ROOT / "src"


def _on_vercel() -> bool:
    return os.environ.get("VERCEL") == "1"


def _vercel_environment() -> str:
    return os.environ.get("VERCEL_ENV", "")


def _configured_database_url() -> str | None:
    for key in ("HOUSE_BUILD_MONITOR_DATABASE_URL", "DATABASE_URL"):
        value = os.environ.get(key, "").strip()
        if value:
            return value
    return None


def _load_settings():
    if str(_SRC_ROOT) not in sys.path:
        sys.path.insert(0, str(_SRC_ROOT))
    from settings import Settings

    return Settings()


def _require_postgres_for_production_build() -> None:
    if _configured_database_url() is None:
        print(
            "Vercel production build: set DATABASE_URL or HOUSE_BUILD_MONITOR_DATABASE_URL "
            "to a Postgres connection string before migrations run.",
            file=sys.stderr,
        )
        raise SystemExit(1)
    settings = _load_settings()
    if settings.is_sqlite_database_url:
        print(
            "Vercel production build: refusing to migrate SQLite; configure Postgres via DATABASE_URL.",
            file=sys.stderr,
        )
        raise SystemExit(1)
    if not settings.is_postgres_database_url:
        print(
            f"Vercel production build: unsupported database_url {settings.database_url!r}.",
            file=sys.stderr,
        )
        raise SystemExit(1)


def should_run_migrations() -> bool:
    """Return whether Alembic should run for this Vercel build environment."""
    if not _on_vercel():
        return True
    vercel_env = _vercel_environment()
    if vercel_env == "production":
        _require_postgres_for_production_build()
        return True
    if _configured_database_url() is None:
        print(
            f"Vercel {vercel_env or 'preview'} build: skipping Alembic (no DATABASE_URL).",
            file=sys.stderr,
        )
        return False
    settings = _load_settings()
    if settings.is_sqlite_database_url:
        print(
            f"Vercel {vercel_env or 'preview'} build: skipping Alembic (SQLite URL).",
            file=sys.stderr,
        )
        return False
    if not settings.is_postgres_database_url:
        print(
            f"Vercel {vercel_env or 'preview'} build: unsupported database_url "
            f"{settings.database_url!r}.",
            file=sys.stderr,
        )
        raise SystemExit(1)
    return True


def main() -> None:
    if not should_run_migrations():
        return
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=_REPO_ROOT,
        check=True,
    )


if __name__ == "__main__":
    main()