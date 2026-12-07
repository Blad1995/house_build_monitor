from __future__ import annotations

from pathlib import Path

from sqlalchemy.engine import Engine
from sqlalchemy.ext.asyncio import AsyncEngine

from database.connection import engine as app_engine
from database.connection import session_manager
from settings import DEFAULT_SQLITE_URL

_GUARD_MESSAGE = "refusing to use the production database in tests"
_PRODUCTION_FILE = Path("data/house.db").resolve()
_ASYNC_PREFIX = "sqlite+aiosqlite:///"


def _sqlite_file_path(url: str) -> Path | None:
    for prefix in ("sqlite:///", _ASYNC_PREFIX):
        if url.startswith(prefix):
            raw = url.removeprefix(prefix)
            if not raw or raw == ":memory:":
                return None
            return Path(raw).resolve()
    return None


def _is_production_url(url: str) -> bool:
    if url == DEFAULT_SQLITE_URL:
        return True
    async_default = f"sqlite+aiosqlite:///{_PRODUCTION_FILE.name}"
    if url == async_default or url == f"sqlite+aiosqlite:///{_PRODUCTION_FILE}":
        return True
    file_path = _sqlite_file_path(url)
    return file_path is not None and file_path == _PRODUCTION_FILE


def assert_safe_test_database(url: str, engine: Engine | AsyncEngine) -> None:
    """Refuse URLs or engines that target the production SQLite file."""
    if _is_production_url(url):
        raise RuntimeError(_GUARD_MESSAGE)
    if engine is app_engine:
        raise RuntimeError(_GUARD_MESSAGE)
    if session_manager.engine is not None and engine is session_manager.engine:
        raise RuntimeError(_GUARD_MESSAGE)
