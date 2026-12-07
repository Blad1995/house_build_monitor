from __future__ import annotations

from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import AsyncSession

from database.connection import session_manager


async def get_db_connection() -> AsyncGenerator[AsyncSession]:
    """Yield a session for reads and roll it back on close.

    This dependency does not commit. A handler that changes rows loses those
    changes when the request ends.
    """
    if session_manager.session_factory is None:
        raise RuntimeError("Database session factory is not initialized.")
    async with session_manager.session_factory() as session:
        try:
            yield session
        finally:
            await session.rollback()


async def get_db_transaction() -> AsyncGenerator[AsyncSession]:
    """Yield one session and commit it after the handler returns.

    Any exception rolls back every flush from that request. The service layer
    still only flushes. This dependency is the commit boundary.
    """
    if session_manager.session_factory is None:
        raise RuntimeError("Database session factory is not initialized.")
    async with session_manager.session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
