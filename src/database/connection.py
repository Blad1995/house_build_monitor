from __future__ import annotations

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

from settings import get_settings


def database_url() -> str:
    """Return the configured database URL for sync tools such as Alembic."""
    return get_settings().sync_database_url()


def async_database_url() -> str:
    """Return the async SQLAlchemy URL for the application runtime."""
    return get_settings().async_database_url()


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


class SessionManager:
    """Own the async engine and session factory for the application runtime."""

    def __init__(self) -> None:
        self.engine: AsyncEngine | None = None
        self.session_factory: async_sessionmaker[AsyncSession] | None = None

    def init_db(self, url: str | None = None) -> None:
        """Create the async engine and session factory from the configured URL."""
        self.engine = create_async_db_engine(url)
        self.session_factory = async_sessionmaker(
            bind=self.engine,
            autoflush=False,
            expire_on_commit=False,
            class_=AsyncSession,
        )

    async def close(self) -> None:
        """Dispose of the async engine and clear factory references."""
        if self.engine is not None:
            await self.engine.dispose()
        self.engine = None
        self.session_factory = None

    async def get_session(self) -> AsyncGenerator[AsyncSession]:
        """Yield a session inside the factory context manager.

        Rolls back on exception before re-raising. Callers commit when they
        own the transaction boundary.
        """
        if self.session_factory is None:
            raise RuntimeError("Database session factory is not initialized.")
        async with self.session_factory() as session:
            try:
                yield session
            except Exception:
                await session.rollback()
                raise


session_manager = SessionManager()
session_manager.init_db()

engine = create_db_engine()


async def get_async_session() -> AsyncGenerator[AsyncSession]:
    """Yield an async session using the shared session manager."""
    async for session in session_manager.get_session():
        yield session
