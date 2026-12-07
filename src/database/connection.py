from __future__ import annotations

import os
from collections.abc import AsyncGenerator
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

DEFAULT_SQLITE_URL = "sqlite:///data/house.db"
ENV_DATABASE_URL = "HOUSE_BUILD_MONITOR_DATABASE_URL"

_ASYNC_DRIVER_PREFIX = "sqlite+aiosqlite://"


def database_url() -> str:
    """Return the configured database URL for sync tools such as Alembic."""
    return os.environ.get(ENV_DATABASE_URL, DEFAULT_SQLITE_URL)


def async_database_url() -> str:
    """Return the async SQLAlchemy URL for the application runtime."""
    return _to_async_url(database_url())


def _to_async_url(url: str) -> str:
    if url.startswith(_ASYNC_DRIVER_PREFIX):
        return url
    if url == "sqlite://":
        return f"{_ASYNC_DRIVER_PREFIX}/:memory:"
    if url.startswith("sqlite:///"):
        return f"{_ASYNC_DRIVER_PREFIX}/{url.removeprefix('sqlite:///')}"
    if url.startswith("sqlite://"):
        return f"{_ASYNC_DRIVER_PREFIX}{url.removeprefix('sqlite:')}"
    msg = f"unsupported database URL for async engine: {url!r}"
    raise ValueError(msg)


def _ensure_sqlite_parent(url: str) -> None:
    prefix = "sqlite+aiosqlite:///"
    if not url.startswith(prefix):
        return
    db_path = Path(url.removeprefix(prefix))
    if db_path.parent.parts:
        db_path.parent.mkdir(parents=True, exist_ok=True)


def create_db_engine(url: str | None = None) -> Engine:
    """Build a sync engine for migrations and other sync tooling."""
    resolved = url or database_url()
    connect_args: dict[str, bool] = {}
    if resolved.startswith("sqlite:"):
        connect_args["check_same_thread"] = False
    return create_engine(resolved, connect_args=connect_args)


def create_async_db_engine(url: str | None = None) -> AsyncEngine:
    """Build the async engine used by the API, services, and CLI."""
    resolved = url or async_database_url()
    _ensure_sqlite_parent(resolved)
    return create_async_engine(resolved)


engine = create_db_engine()
async_engine = create_async_db_engine()
AsyncSessionLocal = async_sessionmaker(
    bind=async_engine,
    autoflush=False,
    expire_on_commit=False,
    class_=AsyncSession,
)


async def get_async_session() -> AsyncGenerator[AsyncSession]:
    """Yield an async session and close it when the caller is done."""
    session = AsyncSessionLocal()
    try:
        yield session
    finally:
        await session.close()
