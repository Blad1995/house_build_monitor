"""Vercel API service build step: guard database URL, then run Alembic."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

_REPO_ROOT = Path(__file__).resolve().parents[1]
_SRC_ROOT = _REPO_ROOT / "src"


def _ensure_src_first_on_sys_path() -> None:
    src_str = str(_SRC_ROOT)
    if src_str in sys.path:
        sys.path.remove(src_str)
    sys.path.insert(0, src_str)


_ensure_src_first_on_sys_path()


def _on_vercel() -> bool:
    return os.environ.get("VERCEL") == "1"


def _vercel_environment() -> str:
    return os.environ.get("VERCEL_ENV", "")


def _load_settings():
    _ensure_src_first_on_sys_path()
    from settings import Settings

    return Settings()


def _database_url_configured() -> bool:
    _ensure_src_first_on_sys_path()
    from settings import resolve_database_url_from_environ

    return resolve_database_url_from_environ() is not None


def _require_postgres_for_production_build() -> None:
    if not _database_url_configured():
        print(
            "Vercel production build: set DATABASE_URL, HOUSE_BUILD_MONITOR_DATABASE_URL, "
            "or Neon DATABASE_URL_DATABASE_URL / DATABASE_URL_POSTGRES_URL before migrations.",
            file=sys.stderr,
        )
        raise SystemExit(1)
    settings = _load_settings()
    if settings.is_sqlite_database_url:
        print(
            "Vercel production build: refusing to migrate SQLite; configure Postgres.",
            file=sys.stderr,
        )
        raise SystemExit(1)
    if not settings.is_postgres_database_url:
        print(
            "Vercel production build: configured database URL is not Postgres.",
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
    if not _database_url_configured():
        print(
            f"Vercel {vercel_env or 'preview'} build: skipping Alembic (no database URL env).",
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
            f"Vercel {vercel_env or 'preview'} build: configured database URL is not Postgres.",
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